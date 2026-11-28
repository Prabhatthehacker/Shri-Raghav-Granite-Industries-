import React from 'react';
import { Text } from 'react-native';
import { Card, Empty, Grid, H, Line, Screen, Stat, C } from '../../src/ui';
import { useQuery } from '../../src/db/useQuery';
import { formatINR, fmtQty } from '../../src/core/money';
import { todayStr } from '../../src/core/date';
import { STOCK_SQL } from '../../src/db/queries';
import { BarChart } from '../../src/components/BarChart';

export default function Dashboard() {
  const t = todayStr(), m = t.slice(0, 7);
  const { rows: [k] } = useQuery<any>(`SELECT
    COALESCE((SELECT SUM(total_paise) FROM sales_invoices WHERE kind='tax_invoice' AND date='${t}'),0) salesToday,
    COALESCE((SELECT SUM(total_paise) FROM purchases WHERE date='${t}'),0) purchToday,
    COALESCE((SELECT SUM(amount_paise) FROM payments WHERE direction='received' AND date='${t}'),0) recvToday,
    COALESCE((SELECT SUM(amount_paise) FROM payments WHERE direction='paid' AND date='${t}'),0) paidToday,
    COALESCE((SELECT SUM(total_paise-received_paise) FROM sales_invoices WHERE kind='tax_invoice'),0) pendCust,
    COALESCE((SELECT SUM(total_paise-paid_paise) FROM purchases),0) pendSup,
    COALESCE((SELECT SUM(crushed_milli+dust_milli) FROM production_batches WHERE status='approved' AND substr(at,1,10)='${t}'),0) prodToday,
    COALESCE((SELECT SUM(l.credit_paise-l.debit_paise) FROM journal_lines l JOIN journal_entries e ON e.id=l.entry_id JOIN accounts a ON a.id=l.account_id WHERE a.type='income' AND substr(e.date,1,7)='${m}'),0) rev,
    COALESCE((SELECT SUM(l.debit_paise-l.credit_paise) FROM journal_lines l JOIN journal_entries e ON e.id=l.entry_id JOIN accounts a ON a.id=l.account_id WHERE a.type='expense' AND substr(e.date,1,7)='${m}'),0) exp`);
  const { rows: stock } = useQuery<any>(STOCK_SQL);
  const { rows: recent } = useQuery<any>(`SELECT date, 'Invoice '||number AS label, total_paise AS amt FROM sales_invoices UNION ALL SELECT date, 'Purchase '||COALESCE(invoice_no,'#'||id), total_paise FROM purchases UNION ALL SELECT date, 'Payment '||direction, amount_paise FROM payments ORDER BY date DESC LIMIT 6`);
  const { rows: prod } = useQuery<any>('SELECT batch_no, at, status, crushed_milli+dust_milli AS out FROM production_batches ORDER BY id DESC LIMIT 4');
  const { rows: due } = useQuery<any>(`SELECT code||' service' AS label, next_service_date AS due FROM machines WHERE next_service_date IS NOT NULL AND next_service_date<=date('now','+30 day')
    UNION ALL SELECT reg_no||' insurance', insurance_expiry FROM vehicles WHERE insurance_expiry IS NOT NULL AND insurance_expiry<=date('now','+30 day')
    UNION ALL SELECT reg_no||' permit', permit_expiry FROM vehicles WHERE permit_expiry IS NOT NULL AND permit_expiry<=date('now','+30 day')
    UNION ALL SELECT reg_no||' pollution cert.', puc_expiry FROM vehicles WHERE puc_expiry IS NOT NULL AND puc_expiry<=date('now','+30 day') ORDER BY 2`);
  const { rows: chart } = useQuery<any>(`SELECT substr(e.date,1,7) m, SUM(CASE WHEN a.type='income' THEN l.credit_paise-l.debit_paise ELSE 0 END) rev, SUM(CASE WHEN a.type='expense' THEN l.debit_paise-l.credit_paise ELSE 0 END) exp FROM journal_lines l JOIN journal_entries e ON e.id=l.entry_id JOIN accounts a ON a.id=l.account_id GROUP BY m ORDER BY m DESC LIMIT 6`);
  if (!k) return <Screen><H>Dashboard</H></Screen>;
  const profit = k.rev - k.exp;
  return (
    <Screen>
      <H>Dashboard</H>
      <Grid>
        <Stat label="Today's sales" value={formatINR(k.salesToday)} tone="good" />
        <Stat label="Today's purchases" value={formatINR(k.purchToday)} />
        <Stat label="Money received" value={formatINR(k.recvToday)} tone="good" />
        <Stat label="Money paid" value={formatINR(k.paidToday)} tone="bad" />
        <Stat label="Pending from customers" value={formatINR(k.pendCust)} tone="info" />
        <Stat label="Pending to suppliers" value={formatINR(k.pendSup)} tone="bad" />
        <Stat label="Production today (t)" value={fmtQty(k.prodToday) || '0'} />
        <Stat label="Monthly revenue" value={formatINR(k.rev)} tone="good" />
        <Stat label="Monthly expenses" value={formatINR(k.exp)} tone="bad" />
        <Stat label="Profit (month)" value={formatINR(profit)} tone={profit >= 0 ? 'good' : 'bad'} />
      </Grid>
      <Card title="Revenue vs expenses">{chart.length ? <BarChart data={[...chart].reverse().map(c => ({ label: c.m, a: c.rev, b: c.exp }))} /> : <Empty text="No postings yet" />}</Card>
      <Card title="Current inventory">{stock.map(s => <Line key={s.id} left={s.name} sub={s.qty <= s.low_stock_milli && s.low_stock_milli > 0 ? 'Low stock' : undefined} right={`${fmtQty(s.qty)} ${s.base_unit}`} rightColor={s.low_stock_milli > 0 && s.qty <= s.low_stock_milli ? C.bad : C.text} />)}</Card>
      <Card title="Recent transactions">{recent.length ? recent.map((r, i) => <Line key={i} left={r.label} sub={r.date} right={formatINR(r.amt)} />) : <Empty text="Nothing yet" />}</Card>
      <Card title="Recent production">{prod.length ? prod.map(p => <Line key={p.batch_no} left={p.batch_no} sub={`${p.at.slice(0, 10)} · ${p.status}`} right={`${fmtQty(p.out)} t`} />) : <Empty text="No batches" />}</Card>
      <Card title="Upcoming maintenance & renewals (30 days)">{due.length ? due.map((d, i) => <Line key={i} left={d.label} right={d.due} rightColor={C.accent} />) : <Empty text="Nothing due" />}</Card>
    </Screen>
  );
}
