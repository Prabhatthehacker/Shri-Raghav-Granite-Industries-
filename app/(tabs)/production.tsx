import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Chips, Field, H, Line, Screen, confirmAction, useAction, C } from '../../src/ui';
import { useQuery } from '../../src/db/useQuery';
import { useDb } from '../../src/db/DbProvider';
import { useAuth } from '../../src/state/store';
import { approveBatch, rejectBatch, saveBatch } from '../../src/services/production';
import { formatINR, fmtQty, parseMilli, rupeesToPaise } from '../../src/core/money';
import { nowIso } from '../../src/core/date';
import { can } from '../../src/core/rbac';

export default function Production() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows: batches } = useQuery<any>(`SELECT b.*, (SELECT unit_cost_paise FROM stock_movements WHERE source_type='production' AND source_id=b.id AND kind='production_in' LIMIT 1) AS unit_cost FROM production_batches b ORDER BY b.id DESC LIMIT 20`);
  const { rows: machines } = useQuery<any>('SELECT id, code FROM machines ORDER BY code');
  const [f, setF] = useState({ batch: '', raw: '', crushed: '', dust: '', op: '', shift: 'Day', elec: '', diesel: '', labour: '', hours: '', down: '', notes: '' });
  const [mid, setMid] = useState<number | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }));
  const rp = (s: string) => (s.trim() ? rupeesToPaise(s) : 0);
  let loss = '';
  try { loss = fmtQty(parseMilli(f.raw || '0') - parseMilli(f.crushed || '0') - parseMilli(f.dust || '0')); } catch {}
  return (
    <Screen>
      <H>Production</H>
      {can(user.role, 'record_production') && (
        <Card title="New batch (pending approval)">
          <Field label="Batch number" value={f.batch} onChangeText={set('batch')} placeholder={`B-${nowIso().slice(0, 10)}-01`} />
          <Chips label="Machine" options={machines.map(m => ({ value: m.id, label: m.code }))} value={mid} onChange={setMid} />
          <Field label="Operator" value={f.op} onChangeText={set('op')} />
          <Chips label="Shift" options={['Day', 'Night'].map(s => ({ value: s, label: s }))} value={f.shift} onChange={set('shift')} />
          <Field label="Raw stone input (t)" value={f.raw} onChangeText={set('raw')} keyboardType="decimal-pad" />
          <Field label="Crushed stone output (t)" value={f.crushed} onChangeText={set('crushed')} keyboardType="decimal-pad" />
          <Field label={`Stone dust output (t) — loss auto: ${loss || '—'} t`} value={f.dust} onChangeText={set('dust')} keyboardType="decimal-pad" />
          <Field label="Electricity cost (₹)" value={f.elec} onChangeText={set('elec')} keyboardType="decimal-pad" />
          <Field label="Diesel cost (₹)" value={f.diesel} onChangeText={set('diesel')} keyboardType="decimal-pad" />
          <Field label="Labour cost (₹)" value={f.labour} onChangeText={set('labour')} keyboardType="decimal-pad" />
          <Field label="Machine hours" value={f.hours} onChangeText={set('hours')} keyboardType="decimal-pad" />
          <Field label="Downtime (minutes)" value={f.down} onChangeText={set('down')} keyboardType="number-pad" />
          <Field label="Notes" value={f.notes} onChangeText={set('notes')} />
          <Btn label="Save batch" onPress={() => run(async () => {
            const at = nowIso();
            await saveBatch(db, { batchNo: f.batch.trim() || `B-${at.replace(/\D/g, '').slice(2, 12)}`, at, machineId: mid, operator: f.op, shift: f.shift,
              rawMilli: parseMilli(f.raw), crushedMilli: parseMilli(f.crushed || '0'), dustMilli: parseMilli(f.dust || '0'),
              electricityPaise: rp(f.elec), dieselPaise: rp(f.diesel), labourPaise: rp(f.labour),
              hoursMilli: f.hours ? parseMilli(f.hours) : 0, downtimeMin: f.down ? parseInt(f.down, 10) : 0, notes: f.notes });
            setF({ batch: '', raw: '', crushed: '', dust: '', op: '', shift: 'Day', elec: '', diesel: '', labour: '', hours: '', down: '', notes: '' });
          }, 'Batch saved — awaiting approval. Stock updates only on approval.')} />
        </Card>
      )}
      <Card title="Batches">
        {batches.map(b => {
          const yieldPct = ((b.crushed_milli + b.dust_milli) * 100 / b.raw_input_milli).toFixed(1);
          return (
            <View key={b.id}>
              <Line left={`${b.batch_no} · ${b.status}`} sub={`${b.at.replace('T', ' ')} · in ${fmtQty(b.raw_input_milli)} t → ${fmtQty(b.crushed_milli)} crushed + ${fmtQty(b.dust_milli)} dust · loss ${fmtQty(b.loss_milli)} t · yield ${yieldPct}%${b.unit_cost != null ? ' · cost/t ' + formatINR(b.unit_cost) : ''}`}
                right={b.status === 'approved' ? '✔' : b.status === 'rejected' ? '✖' : '…'} rightColor={b.status === 'approved' ? C.good : b.status === 'rejected' ? C.bad : C.accent} />
              {b.status === 'pending' && can(user.role, 'approve_production') && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Btn small label="Approve" onPress={() => confirmAction('Approve batch', 'Raw stone will be deducted and finished stock added.', () => run(() => approveBatch(db, b.id, user), 'Approved'))} />
                  <Btn small kind="ghost" label="Reject" onPress={() => run(() => rejectBatch(db, b.id, user))} />
                </View>
              )}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}
