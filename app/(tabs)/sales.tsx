import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Btn, Card, Chips, Empty, Field, H, Line, Screen, useAction, C } from '../../src/ui';
import { useQuery } from '../../src/db/useQuery';
import { useDb } from '../../src/db/DbProvider';
import { useAuth } from '../../src/state/store';
import { createInvoice } from '../../src/services/sales';
import { shareInvoicePdf } from '../../src/services/invoicePdf';
import { formatINR, parseMilli, rupeesToPaise } from '../../src/core/money';
import { todayStr } from '../../src/core/date';
import { can } from '../../src/core/rbac';

export default function Sales() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows: invs } = useQuery<any>("SELECT i.*, p.name cn FROM sales_invoices i JOIN parties p ON p.id=i.customer_id ORDER BY i.id DESC LIMIT 30");
  const { rows: customers } = useQuery<any>("SELECT id,name FROM parties WHERE type='customer' ORDER BY name");
  const { rows: products } = useQuery<any>("SELECT id,name FROM products WHERE category<>'raw_stone' ORDER BY id");
  const [cid, setCid] = useState<number | null>(null); const [pid, setPid] = useState<number | null>(null);
  const [qty, setQty] = useState(''); const [rate, setRate] = useState(''); const [disc, setDisc] = useState(''); const [load, setLoad] = useState('');
  return (
    <Screen>
      <H>Sales & invoices</H>
      {can(user.role, 'create_sales') && (
        <Card title="New tax invoice">
          <Chips label="Customer" options={customers.map(c => ({ value: c.id, label: c.name }))} value={cid} onChange={setCid} />
          <Chips label="Product" options={products.map(c => ({ value: c.id, label: c.name }))} value={pid} onChange={setPid} />
          <Field label="Quantity" value={qty} onChangeText={setQty} keyboardType="decimal-pad" />
          <Field label="Rate (₹ per unit)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" />
          <Field label="Discount (₹, optional)" value={disc} onChangeText={setDisc} keyboardType="decimal-pad" />
          <Field label="Loading charges (₹, only if applicable — never added automatically)" value={load} onChangeText={setLoad} keyboardType="decimal-pad" />
          <Btn label="Create invoice" onPress={() => run(async () => {
            if (!cid || !pid) throw new Error('Choose customer and product');
            await createInvoice(db, { customerId: cid, date: todayStr(), userId: user.id,
              items: [{ productId: pid, qtyMilli: parseMilli(qty), ratePaise: rupeesToPaise(rate), discountPaise: disc ? rupeesToPaise(disc) : 0 }],
              loadingChargePaise: load ? rupeesToPaise(load) : 0 });
            setQty(''); setRate(''); setDisc(''); setLoad('');
          }, 'Invoice created. Record the dispatch when the buyer\'s truck loads.')} />
        </Card>
      )}
      <Card title="Invoices">
        {invs.length === 0 ? <Empty text="No invoices yet" /> : invs.map(i => {
          const bal = i.total_paise - i.received_paise;
          return (
            <View key={i.id}>
              <Line left={`${i.number} · ${i.cn}`} sub={`${i.date} · received ${formatINR(i.received_paise)}`} right={formatINR(i.total_paise)} />
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Btn small kind="ghost" label="PDF" onPress={() => run(() => shareInvoicePdf(db, i.id))} />
                {can(user.role, 'record_dispatch') && <Btn small kind="ghost" label="Dispatch" onPress={() => router.push({ pathname: '/dispatch', params: { invoiceId: String(i.id) } })} />}
                <Empty text={bal > 0 ? `Due ${formatINR(bal)}` : 'Paid'} />
              </View>
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}
