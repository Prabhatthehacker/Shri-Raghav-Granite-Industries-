import React, { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Btn, Card, Empty, Field, Line, Screen, useAction } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { saveDispatch } from '../src/services/dispatch';
import { fmtQty, parseMilli } from '../src/core/money';
import { nowIso } from '../src/core/date';

export default function Dispatch() {
  const { invoiceId } = useLocalSearchParams<{ invoiceId: string }>();
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows: [inv] } = useQuery<any>('SELECT i.*, p.name cn FROM sales_invoices i JOIN parties p ON p.id=i.customer_id WHERE i.id=?', [Number(invoiceId)]);
  const { rows: items } = useQuery<any>('SELECT i.*, p.name FROM invoice_items i JOIN products p ON p.id=i.product_id WHERE invoice_id=?', [Number(invoiceId)]);
  const { rows: list } = useQuery<any>('SELECT * FROM dispatches WHERE invoice_id=? ORDER BY id DESC', [Number(invoiceId)]);
  const [editId, setEditId] = useState<number | undefined>();
  const [v, setV] = useState({ veh: '', drv: '', ph: '', gross: '', tare: '' });
  const set = (k: keyof typeof v) => (x: string) => setV(p => ({ ...p, [k]: x }));
  if (!inv) return <Screen top={false}><Empty text="Invoice not found" /></Screen>;
  const item = items[0];
  return (
    <Screen top={false}>
      <Stack.Screen options={{ title: `Dispatch · ${inv.number}`, headerShown: true }} />
      <Card title={`Buyer's vehicle · ${inv.cn}`}>
        <Empty text="Buyer-owned trucks are recorded here only. They are never added to the company fleet and create no company expenses." />
        <Field label="Customer vehicle registration no." value={v.veh} onChangeText={set('veh')} autoCapitalize="characters" />
        <Field label="Driver name (optional)" value={v.drv} onChangeText={set('drv')} />
        <Field label="Driver phone (optional)" value={v.ph} onChangeText={set('ph')} keyboardType="phone-pad" />
        <Field label="Gross weight (t)" value={v.gross} onChangeText={set('gross')} keyboardType="decimal-pad" />
        <Field label="Tare weight (t)" value={v.tare} onChangeText={set('tare')} keyboardType="decimal-pad" />
        <Empty text={`Product: ${item?.name ?? '—'}${editId ? ' · editing dispatch #' + editId + ' (only the weight difference is posted to stock)' : ''}`} />
        <Btn label={editId ? 'Save changes' : 'Record dispatch'} onPress={() => run(async () => {
          if (!item) throw new Error('Invoice has no items');
          await saveDispatch(db, { id: editId, invoiceId: inv.id, customerId: inv.customer_id, productId: item.product_id, customerVehicleNo: v.veh,
            driverName: v.drv || undefined, driverPhone: v.ph || undefined, loadedAt: nowIso(), grossMilli: parseMilli(v.gross), tareMilli: parseMilli(v.tare), userId: user.id });
          setEditId(undefined); setV({ veh: '', drv: '', ph: '', gross: '', tare: '' });
        }, 'Dispatch saved')} />
      </Card>
      <Card title="Dispatches on this invoice">
        {list.map(d => (
          <React.Fragment key={d.id}>
            <Line left={`${d.customer_vehicle_no} · net ${fmtQty(d.net_milli)} t`} sub={`${d.loaded_at.replace('T', ' ')} · gross ${fmtQty(d.gross_milli)} / tare ${fmtQty(d.tare_milli)}`} right={d.status} />
            <Btn small kind="ghost" label="Edit" onPress={() => { setEditId(d.id); setV({ veh: d.customer_vehicle_no, drv: d.driver_name ?? '', ph: d.driver_phone ?? '', gross: fmtQty(d.gross_milli), tare: fmtQty(d.tare_milli) }); }} />
          </React.Fragment>
        ))}
        {list.length === 0 ? <Empty text="No dispatches yet" /> : null}
      </Card>
    </Screen>
  );
}
