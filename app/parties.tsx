import React, { useState } from 'react';
import { Btn, Card, Chips, Empty, Field, Line, Screen, useAction, C } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { audit } from '../src/services/common';
import { useAuth } from '../src/state/store';
import { formatINR, rupeesToPaise } from '../src/core/money';
import { can } from '../src/core/rbac';

export default function Parties() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const [type, setType] = useState<'customer' | 'supplier'>('customer');
  const [q, setQ] = useState('');
  const { rows } = useQuery<any>(type === 'customer'
    ? `SELECT p.*, p.opening_balance_paise + COALESCE((SELECT SUM(total_paise) FROM sales_invoices WHERE customer_id=p.id AND kind='tax_invoice'),0) - COALESCE((SELECT SUM(amount_paise) FROM payments WHERE party_id=p.id AND direction='received'),0) AS bal,
       (SELECT COUNT(*) FROM sales_invoices WHERE customer_id=p.id) AS docs FROM parties p WHERE p.type='customer' AND p.name LIKE ? ORDER BY p.name`
    : `SELECT p.*, p.opening_balance_paise + COALESCE((SELECT SUM(total_paise) FROM purchases WHERE supplier_id=p.id),0) - COALESCE((SELECT SUM(amount_paise) FROM payments WHERE party_id=p.id AND direction='paid'),0) AS bal,
       (SELECT COUNT(*) FROM purchases WHERE supplier_id=p.id) AS docs FROM parties p WHERE p.type='supplier' AND p.name LIKE ? ORDER BY p.name`, [`%${q}%`]);
  const [f, setF] = useState({ name: '', biz: '', phone: '', addr: '', gstin: '', state: '', open: '' });
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }));
  return (
    <Screen top={false}>
      <Chips options={[{ value: 'customer', label: 'Customers' }, { value: 'supplier', label: 'Suppliers' }]} value={type} onChange={setType} />
      {can(user.role, 'manage_parties') && (
        <Card title={`Add ${type}`}>
          <Field label="Name" value={f.name} onChangeText={set('name')} />
          <Field label="Business name" value={f.biz} onChangeText={set('biz')} />
          <Field label="Contact number" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
          <Field label="Address" value={f.addr} onChangeText={set('addr')} />
          <Field label="GSTIN" value={f.gstin} onChangeText={set('gstin')} autoCapitalize="characters" />
          <Field label="State (for GST place of supply)" value={f.state} onChangeText={set('state')} />
          <Field label="Opening balance (₹, owed by customer / to supplier)" value={f.open} onChangeText={set('open')} keyboardType="decimal-pad" />
          <Btn label="Save" onPress={() => run(async () => {
            if (!f.name.trim()) throw new Error('Name required');
            const r = await db.runAsync('INSERT INTO parties(type,name,business_name,phone,address,gstin,state,opening_balance_paise) VALUES(?,?,?,?,?,?,?,?)',
              type, f.name.trim(), f.biz || null, f.phone || null, f.addr || null, f.gstin.trim().toUpperCase() || null, f.state.trim() || null, f.open ? rupeesToPaise(f.open) : 0);
            await audit(db, user.id, 'create', 'parties', r.lastInsertRowId);
            setF({ name: '', biz: '', phone: '', addr: '', gstin: '', state: '', open: '' });
          })} />
        </Card>
      )}
      <Field label="Search" value={q} onChangeText={setQ} />
      <Card title={type === 'customer' ? 'Customer balances' : 'Supplier balances'}>
        {rows.length === 0 ? <Empty text="None yet" /> : rows.map(p => (
          <Line key={p.id} left={p.name + (p.business_name ? ` · ${p.business_name}` : '')} sub={`${p.phone ?? ''} ${p.gstin ?? ''} · ${p.docs} ${type === 'customer' ? 'invoices' : 'purchases'}`}
            right={formatINR(p.bal)} rightColor={p.bal > 0 ? (type === 'customer' ? C.info : C.bad) : C.good} />
        ))}
      </Card>
    </Screen>
  );
}
