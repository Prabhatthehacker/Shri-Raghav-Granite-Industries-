import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { Db } from './common';
import { formatINR } from '../core/money';
import { STOCK_SQL } from '../db/queries';

export type Row = Record<string, string | number>;
const inr = (p: number) => formatINR(p);

async function acctSums(db: Db, from: string, to: string) {
  return db.getAllAsync<{ code: string; name: string; type: string; dr: number; cr: number }>(
    `SELECT a.code, a.name, a.type, COALESCE(SUM(l.debit_paise),0) dr, COALESCE(SUM(l.credit_paise),0) cr
     FROM accounts a LEFT JOIN journal_lines l ON l.account_id=a.id
     LEFT JOIN journal_entries e ON e.id=l.entry_id AND e.date BETWEEN ? AND ?
     WHERE l.id IS NULL OR e.id IS NOT NULL GROUP BY a.id ORDER BY a.code`, from, to);
}

export const REPORTS = ['Trial balance', 'Profit & loss', 'Balance sheet', 'GST summary', 'Daily sales', 'Sales register', 'Purchase register',
  'Customer balances', 'Supplier balances', 'Stock valuation', 'Production', 'Expenses', 'Payments', 'Vehicle expenses', 'Fuel consumption', 'Machine maintenance'] as const;
export type ReportName = typeof REPORTS[number];

export async function runReport(db: Db, name: ReportName, from: string, to: string): Promise<Row[]> {
  switch (name) {
    case 'Trial balance': {
      const s = await acctSums(db, from, to);
      const rows: Row[] = s.filter(a => a.dr || a.cr).map(a => ({ Code: a.code, Account: a.name, Debit: inr(a.dr), Credit: inr(a.cr) }));
      const td = s.reduce((x, a) => x + a.dr, 0), tc = s.reduce((x, a) => x + a.cr, 0);
      rows.push({ Code: '', Account: 'TOTAL', Debit: inr(td), Credit: inr(tc) });
      return rows;
    }
    case 'Profit & loss': {
      const s = await acctSums(db, from, to);
      const inc = s.filter(a => a.type === 'income'), exp = s.filter(a => a.type === 'expense');
      const ti = inc.reduce((x, a) => x + a.cr - a.dr, 0), te = exp.reduce((x, a) => x + a.dr - a.cr, 0);
      return [...inc.map(a => ({ Section: 'Income', Account: a.name, Amount: inr(a.cr - a.dr) })),
        { Section: 'Income', Account: 'Total income', Amount: inr(ti) },
        ...exp.filter(a => a.dr || a.cr).map(a => ({ Section: 'Expense', Account: a.name, Amount: inr(a.dr - a.cr) })),
        { Section: 'Expense', Account: 'Total expenses', Amount: inr(te) },
        { Section: 'Result', Account: ti - te >= 0 ? 'Net profit' : 'Net loss', Amount: inr(ti - te) }];
    }
    case 'Balance sheet': {
      const s = await acctSums(db, '0000-01-01', to);
      const bal = (t: string, sign: 1 | -1) => s.filter(a => a.type === t).map(a => ({ a, v: sign * (a.dr - a.cr) }));
      const assets = bal('asset', 1), liab = bal('liability', -1), eq = bal('equity', -1);
      const profit = s.filter(a => a.type === 'income').reduce((x, a) => x + a.cr - a.dr, 0) - s.filter(a => a.type === 'expense').reduce((x, a) => x + a.dr - a.cr, 0);
      const ta = assets.reduce((x, r) => x + r.v, 0), tl = liab.reduce((x, r) => x + r.v, 0) + eq.reduce((x, r) => x + r.v, 0) + profit;
      return [...assets.filter(r => r.v).map(r => ({ Section: 'Assets', Account: r.a.name, Amount: inr(r.v) })), { Section: 'Assets', Account: 'Total assets', Amount: inr(ta) },
        ...liab.filter(r => r.v).map(r => ({ Section: 'Liabilities', Account: r.a.name, Amount: inr(r.v) })),
        ...eq.filter(r => r.v).map(r => ({ Section: 'Equity', Account: r.a.name, Amount: inr(r.v) })),
        { Section: 'Equity', Account: 'Retained profit', Amount: inr(profit) },
        { Section: 'Total', Account: 'Liabilities + equity', Amount: inr(tl) }];
    }
    case 'GST summary': {
      const s = await acctSums(db, from, to); const g = (c: string) => s.find(a => a.code === c)!;
      const out = ['2101', '2102', '2103'].map(c => g(c).cr - g(c).dr), inn = ['1301', '1302', '1303'].map(c => g(c).dr - g(c).cr);
      const lab = ['CGST', 'SGST', 'IGST'];
      return [...lab.map((l, i) => ({ Item: `Output ${l}`, Amount: inr(out[i]) })), ...lab.map((l, i) => ({ Item: `Input credit ${l}`, Amount: inr(inn[i]) })),
        { Item: 'Net payable (before accountant review)', Amount: inr(out.reduce((x, y) => x + y, 0) - inn.reduce((x, y) => x + y, 0)) }];
    }
    case 'Daily sales':
      return (await db.getAllAsync<any>("SELECT date, COUNT(*) n, SUM(total_paise) t FROM sales_invoices WHERE kind='tax_invoice' AND date BETWEEN ? AND ? GROUP BY date ORDER BY date", from, to))
        .map(r => ({ Date: r.date, Invoices: r.n, Total: inr(r.t) }));
    case 'Sales register':
      return (await db.getAllAsync<any>("SELECT i.*, p.name cn, p.gstin FROM sales_invoices i JOIN parties p ON p.id=i.customer_id WHERE i.date BETWEEN ? AND ? ORDER BY i.date,i.id", from, to))
        .map(r => ({ Date: r.date, Invoice: r.number, Customer: r.cn, GSTIN: r.gstin ?? '', Taxable: inr(r.taxable_paise), CGST: inr(r.cgst_paise), SGST: inr(r.sgst_paise), IGST: inr(r.igst_paise), Total: inr(r.total_paise) }));
    case 'Purchase register':
      return (await db.getAllAsync<any>('SELECT u.*, p.name sn, p.gstin FROM purchases u JOIN parties p ON p.id=u.supplier_id WHERE u.date BETWEEN ? AND ? ORDER BY u.date', from, to))
        .map(r => ({ Date: r.date, Invoice: r.invoice_no ?? '', Supplier: r.sn, GSTIN: r.gstin ?? '', Taxable: inr(r.taxable_paise), GST: inr(r.gst_paise), Total: inr(r.total_paise), Paid: inr(r.paid_paise) }));
    case 'Customer balances':
      return (await db.getAllAsync<any>(`SELECT p.name, p.opening_balance_paise + COALESCE((SELECT SUM(total_paise) FROM sales_invoices WHERE customer_id=p.id AND kind='tax_invoice'),0) - COALESCE((SELECT SUM(amount_paise) FROM payments WHERE party_id=p.id AND direction='received'),0) AS bal FROM parties p WHERE p.type='customer' ORDER BY p.name`))
        .map(r => ({ Customer: r.name, Outstanding: inr(r.bal) }));
    case 'Supplier balances':
      return (await db.getAllAsync<any>(`SELECT p.name, p.opening_balance_paise + COALESCE((SELECT SUM(total_paise) FROM purchases WHERE supplier_id=p.id),0) - COALESCE((SELECT SUM(amount_paise) FROM payments WHERE party_id=p.id AND direction='paid'),0) AS bal FROM parties p WHERE p.type='supplier' ORDER BY p.name`))
        .map(r => ({ Supplier: r.name, Payable: inr(r.bal) }));
    case 'Stock valuation': {
      return (await db.getAllAsync<any>(STOCK_SQL)).map(r => ({ Product: r.name, Qty: (r.qty / 1000).toFixed(3), Unit: r.base_unit, 'Avg cost': inr(r.avg_cost), Value: inr(Math.round(r.qty * r.avg_cost / 1000)) }));
    }
    case 'Production':
      return (await db.getAllAsync<any>('SELECT * FROM production_batches WHERE substr(at,1,10) BETWEEN ? AND ? ORDER BY at', from, to))
        .map(r => ({ Batch: r.batch_no, Date: r.at.slice(0, 10), Status: r.status, 'Raw (t)': r.raw_input_milli / 1000, 'Crushed (t)': r.crushed_milli / 1000, 'Dust (t)': r.dust_milli / 1000, 'Loss (t)': r.loss_milli / 1000, 'Yield %': ((r.crushed_milli + r.dust_milli) * 100 / r.raw_input_milli).toFixed(1) }));
    case 'Expenses':
      return (await db.getAllAsync<any>("SELECT a.name, SUM(l.debit_paise-l.credit_paise) v FROM journal_lines l JOIN journal_entries e ON e.id=l.entry_id JOIN accounts a ON a.id=l.account_id WHERE a.type='expense' AND e.date BETWEEN ? AND ? GROUP BY a.id HAVING v<>0", from, to))
        .map(r => ({ Account: r.name, Amount: inr(r.v) }));
    case 'Payments':
      return (await db.getAllAsync<any>('SELECT y.*, p.name pn FROM payments y JOIN parties p ON p.id=y.party_id WHERE y.date BETWEEN ? AND ? ORDER BY y.date', from, to))
        .map(r => ({ Date: r.date, Party: r.pn, Direction: r.direction, Method: r.method, Reference: r.reference ?? '', Amount: inr(r.amount_paise), Verified: r.verified ? 'Yes' : 'No' }));
    case 'Vehicle expenses':
      return (await db.getAllAsync<any>('SELECT x.*, v.reg_no FROM vehicle_expenses x JOIN vehicles v ON v.id=x.vehicle_id WHERE x.date BETWEEN ? AND ? ORDER BY x.date', from, to))
        .map(r => ({ Date: r.date, Vehicle: r.reg_no, Category: r.category, Amount: inr(r.amount_paise) }));
    case 'Fuel consumption':
      return (await db.getAllAsync<any>('SELECT t.*, v.reg_no FROM incoming_trips t JOIN vehicles v ON v.id=t.vehicle_id WHERE substr(t.arrived_at,1,10) BETWEEN ? AND ? ORDER BY t.arrived_at', from, to))
        .map(r => ({ Date: r.arrived_at.slice(0, 10), Vehicle: r.reg_no, 'Net (t)': r.net_milli / 1000, 'Fuel (L)': (r.fuel_litres_milli ?? 0) / 1000 }));
    case 'Machine maintenance':
      return (await db.getAllAsync<any>('SELECT m.*, c.code FROM machine_maintenance m JOIN machines c ON c.id=m.machine_id WHERE m.date BETWEEN ? AND ? ORDER BY m.date', from, to))
        .map(r => ({ Date: r.date, Machine: r.code, Work: r.description ?? '', Parts: r.spare_parts ?? '', Cost: inr(r.cost_paise) }));
  }
}

const esc = (v: any) => `"${String(v).replace(/"/g, '""')}"`;
export const toCsv = (rows: Row[]) => rows.length ? [Object.keys(rows[0]).map(esc).join(','), ...rows.map(r => Object.values(r).map(esc).join(','))].join('\n') : '';

export async function exportCsv(name: string, rows: Row[]) {
  const uri = `${FileSystem.cacheDirectory}${name.replace(/\W+/g, '_')}.csv`;
  await FileSystem.writeAsStringAsync(uri, toCsv(rows));
  await Sharing.shareAsync(uri, { mimeType: 'text/csv' });
}
export async function exportPdf(title: string, rows: Row[], from: string, to: string) {
  const head = rows.length ? Object.keys(rows[0]) : [];
  const html = `<html><body style="font-family:sans-serif;padding:24px"><h2>${title}</h2><p>${from} to ${to}</p><table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;font-size:12px"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${Object.values(r).map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
}
