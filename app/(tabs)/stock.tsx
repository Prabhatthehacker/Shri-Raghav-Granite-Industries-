import React, { useState } from 'react';
import { Btn, Card, Chips, Empty, Field, H, Line, Screen, useAction, C } from '../../src/ui';
import { useQuery } from '../../src/db/useQuery';
import { useDb } from '../../src/db/DbProvider';
import { useAuth } from '../../src/state/store';
import { STOCK_SQL } from '../../src/db/queries';
import { adjustStock } from '../../src/services/stock';
import { formatINR, fmtQty, parseSignedMilli } from '../../src/core/money';
import { nowIso } from '../../src/core/date';
import { can } from '../../src/core/rbac';

export default function Stock() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows } = useQuery<any>(STOCK_SQL);
  const { rows: moves } = useQuery<any>('SELECT m.*, p.name FROM stock_movements m JOIN products p ON p.id=m.product_id ORDER BY m.id DESC LIMIT 15');
  const [pid, setPid] = useState<number | null>(null);
  const [qty, setQty] = useState(''); const [note, setNote] = useState('');
  return (
    <Screen>
      <H>Stock</H>
      <Card title="Current stock & valuation (weighted average)">
        {rows.map(r => <Line key={r.id} left={r.name} sub={`Avg ${formatINR(r.avg_cost)} / ${r.base_unit}`} right={`${fmtQty(r.qty)} ${r.base_unit}`} rightColor={r.low_stock_milli > 0 && r.qty <= r.low_stock_milli ? C.bad : C.text} />)}
        <Line left="Total value" right={formatINR(rows.reduce((s, r) => s + Math.round(r.qty * r.avg_cost / 1000), 0))} />
      </Card>
      {can(user.role, 'adjust_stock') && (
        <Card title="Stock adjustment (+ or −)">
          <Chips label="Product" options={rows.map(r => ({ value: r.id, label: r.name }))} value={pid} onChange={setPid} />
          <Field label="Quantity (e.g. 5 or -2.5)" value={qty} onChangeText={setQty} keyboardType="numbers-and-punctuation" />
          <Field label="Reason (required)" value={note} onChangeText={setNote} />
          <Btn label="Post adjustment" onPress={() => run(async () => {
            if (!pid) throw new Error('Choose a product'); if (!note.trim()) throw new Error('Reason required');
            await adjustStock(db, pid, parseSignedMilli(qty), nowIso(), note.trim(), user.id); setQty(''); setNote('');
          }, 'Stock adjusted')} />
          <Empty text="Purchases add stock inward; production and dispatch move it automatically." />
        </Card>
      )}
      <Card title="Movement history">
        {moves.map(m => <Line key={m.id} left={`${m.name} · ${m.kind}`} sub={`${m.at.replace('T', ' ')}${m.batch_ref ? ' · ' + m.batch_ref : ''}${m.note ? ' · ' + m.note : ''}`} right={fmtQty(m.qty_milli)} />)}
      </Card>
    </Screen>
  );
}
