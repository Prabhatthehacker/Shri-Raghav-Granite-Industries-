import React, { useState } from 'react';
import { Btn, Card, Chips, Empty, Field, Line, Screen, useAction } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { createPurchase } from '../src/services/purchases';
import { formatINR, parseMilli, rupeesToPaise } from '../src/core/money';
import { todayStr } from '../src/core/date';
import { can } from '../src/core/rbac';

export default function Purchases() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows } = useQuery<any>('SELECT u.*, p.name sn FROM purchases u JOIN parties p ON p.id=u.supplier_id ORDER BY u.id DESC LIMIT 30');
  const { rows: sups } = useQuery<any>("SELECT id,name FROM parties WHERE type='supplier' ORDER BY name");
  const { rows: prods } = useQuery<any>('SELECT id,name FROM products ORDER BY id');
  const [sid, setSid] = useState<number | null>(null); const [pid, setPid] = useState<number | null>(null);
  const [f, setF] = useState({ inv: '', qty: '', rate: '', gst: '', due: '' });
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }));
  return (
    <Screen top={false}>
      {can(user.role, 'create_purchase') && (
        <Card title="New purchase (adds stock inward)">
          <Chips label="Supplier" options={sups.map(s => ({ value: s.id, label: s.name }))} value={sid} onChange={setSid} />
          <Chips label="Item" options={prods.map(s => ({ value: s.id, label: s.name }))} value={pid} onChange={setPid} />
          <Field label="Supplier invoice no." value={f.inv} onChangeText={set('inv')} />
          <Field label="Quantity" value={f.qty} onChangeText={set('qty')} keyboardType="decimal-pad" />
          <Field label="Unit price (₹, excl. GST)" value={f.rate} onChangeText={set('rate')} keyboardType="decimal-pad" />
          <Field label="GST % (0 if none)" value={f.gst} onChangeText={set('gst')} keyboardType="decimal-pad" />
          <Field label="Payment due date (YYYY-MM-DD)" value={f.due} onChangeText={set('due')} />
          <Btn label="Save purchase" onPress={() => run(async () => {
            if (!sid || !pid) throw new Error('Choose supplier and item');
            await createPurchase(db, { supplierId: sid, invoiceNo: f.inv, date: todayStr(), dueDate: f.due || undefined, userId: user.id,
              items: [{ productId: pid, qtyMilli: parseMilli(f.qty), ratePaise: rupeesToPaise(f.rate), gstBps: Math.round(parseFloat(f.gst || '0') * 100) }] });
            setF({ inv: '', qty: '', rate: '', gst: '', due: '' });
          }, 'Purchase saved')} />
        </Card>
      )}
      <Card title="Purchases">
        {rows.length === 0 ? <Empty text="No purchases yet" /> : rows.map(r => (
          <Line key={r.id} left={`${r.invoice_no ?? '#' + r.id} · ${r.sn}`} sub={`${r.date} · paid ${formatINR(r.paid_paise)}${r.due_date ? ' · due ' + r.due_date : ''}`} right={formatINR(r.total_paise)} />
        ))}
      </Card>
    </Screen>
  );
}
