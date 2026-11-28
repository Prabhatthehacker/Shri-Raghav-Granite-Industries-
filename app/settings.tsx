import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Btn, Card, Chips, Empty, Field, Line, Screen, confirmAction, useAction } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { audit, setSetting } from '../src/services/common';
import { createUser } from '../src/state/auth';
import { backupDatabase, restoreDatabase } from '../src/services/backup';
import { can, Role } from '../src/core/rbac';

const KEYS: [string, string][] = [['business_name', 'Business name'], ['address', 'Address'], ['gstin', 'GSTIN'], ['phone', 'Phone'], ['state', 'State (GST place of supply)'], ['invoice_footer', 'Invoice footer']];

export default function Settings() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows: st } = useQuery<any>('SELECT * FROM settings');
  const { rows: prods } = useQuery<any>('SELECT * FROM products ORDER BY id');
  const { rows: rates } = useQuery<any>('SELECT * FROM tax_rates ORDER BY hsn, effective_from DESC');
  const { rows: users } = useQuery<any>('SELECT id,name,role,active FROM users ORDER BY id');
  const { rows: logs } = useQuery<any>('SELECT a.*, u.name un FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 20');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [hsn, setHsn] = useState<Record<number, string>>({});
  const [lowStock, setLow] = useState<Record<number, string>>({});
  const [r, setR] = useState({ hsn: '', pct: '', from: '2017-07-01' });
  const [u, setU] = useState({ name: '', pin: '' }); const [role, setRole] = useState<Role>('operator');
  useEffect(() => { setVals(Object.fromEntries(st.map(s => [s.key, s.value ?? '']))); }, [st]);
  const owner = can(user.role, 'edit_settings');
  return (
    <Screen top={false}>
      {owner && <>
        <Card title="Business details">
          {KEYS.map(([k, l]) => <Field key={k} label={l} value={vals[k] ?? ''} onChangeText={x => setVals(p => ({ ...p, [k]: x }))} />)}
          <Chips label="Inventory costing" options={[{ value: 'weighted_average', label: 'Weighted average' }, { value: 'fifo', label: 'FIFO (not yet wired)' }]} value={vals.costing_method} onChange={x => setVals(p => ({ ...p, costing_method: x }))} />
          <Btn label="Save details" onPress={() => run(async () => { for (const [k] of KEYS) await setSetting(db, k, vals[k] ?? ''); await setSetting(db, 'costing_method', vals.costing_method ?? 'weighted_average'); await audit(db, user.id, 'edit', 'settings'); }, 'Saved')} />
        </Card>
        <Card title="Products & GST">
          {prods.map(p => (
            <React.Fragment key={p.id}>
              <Field label={`${p.name} — HSN code`} value={hsn[p.id] ?? p.hsn ?? ''} onChangeText={x => setHsn(h => ({ ...h, [p.id]: x }))} keyboardType="number-pad" />
              <Field label={`${p.name} — low-stock alert level (${p.base_unit})`} value={lowStock[p.id] ?? String(p.low_stock_milli / 1000)} onChangeText={x => setLow(h => ({ ...h, [p.id]: x }))} keyboardType="decimal-pad" />
            </React.Fragment>
          ))}
          <Btn label="Save products" onPress={() => run(async () => {
            for (const p of prods) await db.runAsync('UPDATE products SET hsn=?, low_stock_milli=? WHERE id=?', (hsn[p.id] ?? p.hsn ?? '').trim() || null, Math.round(parseFloat(lowStock[p.id] ?? String(p.low_stock_milli / 1000)) * 1000) || 0, p.id);
          }, 'Saved')} />
          <Empty text="Add GST rates yourself — none are preloaded. Rates are effective-dated." />
          <Field label="HSN" value={r.hsn} onChangeText={x => setR(p => ({ ...p, hsn: x }))} keyboardType="number-pad" />
          <Field label="GST rate %" value={r.pct} onChangeText={x => setR(p => ({ ...p, pct: x }))} keyboardType="decimal-pad" />
          <Field label="Effective from (YYYY-MM-DD)" value={r.from} onChangeText={x => setR(p => ({ ...p, from: x }))} />
          <Btn kind="ghost" label="Add GST rate" onPress={() => run(async () => {
            if (!r.hsn.trim() || !r.pct) throw new Error('HSN and rate required');
            await db.runAsync('INSERT INTO tax_rates(hsn,rate_bps,effective_from) VALUES(?,?,?)', r.hsn.trim(), Math.round(parseFloat(r.pct) * 100), r.from);
            setR({ hsn: '', pct: '', from: '2017-07-01' });
          })} />
          {rates.map(x => <Line key={x.id} left={`HSN ${x.hsn}`} sub={`from ${x.effective_from}`} right={`${x.rate_bps / 100}%`} />)}
        </Card>
        <Card title="Users & roles">
          {users.map(x => <Line key={x.id} left={x.name} right={x.role} />)}
          <Field label="Name" value={u.name} onChangeText={x => setU(p => ({ ...p, name: x }))} />
          <Field label="PIN (4–8 digits)" value={u.pin} onChangeText={x => setU(p => ({ ...p, pin: x }))} keyboardType="number-pad" secureTextEntry />
          <Chips options={(['owner', 'manager', 'operator', 'accountant'] as Role[]).map(x => ({ value: x, label: x }))} value={role} onChange={setRole} />
          <Btn kind="ghost" label="Add user" onPress={() => run(async () => { await createUser(db, u.name, role, u.pin); setU({ name: '', pin: '' }); })} />
        </Card>
      </>}
      {can(user.role, 'backup') && (
        <Card title="Backup & restore">
          <Btn label="Create backup & share" onPress={() => run(() => backupDatabase(db), 'Backup created')} />
          {can(user.role, 'restore') && <Btn kind="danger" label="Restore from backup file" onPress={() => confirmAction('Restore backup', 'This replaces ALL current data. Restart the app afterwards.', () => run(async () => { if (await restoreDatabase(db)) Alert.alert('Restored', 'Close and reopen the app now.'); }))} />}
        </Card>
      )}
      <Card title="Audit log">
        {logs.map(l => <Line key={l.id} left={`${l.action} ${l.entity}${l.entity_id ? ' #' + l.entity_id : ''}`} sub={`${l.at} · ${l.un ?? 'system'}${l.detail ? ' · ' + l.detail : ''}`} />)}
      </Card>
    </Screen>
  );
}
