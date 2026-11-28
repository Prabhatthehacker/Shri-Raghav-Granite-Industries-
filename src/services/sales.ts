import { Db, acct, L, lines, post, audit, setting, tx } from './common';
import { computeGst, rateOn, TaxRate } from '../core/gst';
import { lineAmount } from '../core/money';
import { financialYear } from '../core/fy';

export interface InvoiceItemInput { productId: number; qtyMilli: number; ratePaise: number; discountPaise?: number }

export async function createInvoice(db: Db, a: {
  customerId: number; date: string; items: InvoiceItemInput[]; loadingChargePaise?: number; userId?: number;
}): Promise<number> {
  if (!a.items.length) throw new Error('Add at least one item');
  return tx(db, async () => {
    const seller = (await setting(db, 'state')).trim();
    if (!seller) throw new Error('Set your business state in Settings (needed for GST place of supply)');
    const cust = await db.getFirstAsync<any>("SELECT * FROM parties WHERE id=? AND type='customer'", a.customerId);
    if (!cust) throw new Error('Customer not found');
    const pos = (cust.state || seller) as string;
    const rates = await db.getAllAsync<TaxRate>('SELECT hsn, rate_bps AS rateBps, effective_from AS effectiveFrom FROM tax_rates');
    let taxable = 0, cgst = 0, sgst = 0, igst = 0, firstBps = 0;
    const rows: any[] = [];
    for (const it of a.items) {
      if (it.qtyMilli <= 0 || it.ratePaise < 0) throw new Error('Quantity must be positive');
      const p = await db.getFirstAsync<any>('SELECT * FROM products WHERE id=?', it.productId);
      if (!p?.hsn) throw new Error(`Set an HSN code for ${p?.name ?? 'the product'} in Settings → Products & GST`);
      const bps = rateOn(rates, p.hsn, a.date);
      if (!firstBps) firstBps = bps;
      const line = lineAmount(it.qtyMilli, it.ratePaise) - (it.discountPaise ?? 0);
      if (line < 0) throw new Error('Discount exceeds line amount');
      const g = computeGst(line, bps, seller, pos);
      taxable += g.taxable; cgst += g.cgst; sgst += g.sgst; igst += g.igst;
      rows.push({ ...it, line, bps });
    }
    // Loading charge is entered explicitly by the user; taxed at the first line's rate. Accountant should review.
    const loading = a.loadingChargePaise ?? 0;
    if (loading > 0) {
      const g = computeGst(loading, firstBps, seller, pos);
      taxable += g.taxable; cgst += g.cgst; sgst += g.sgst; igst += g.igst;
    }
    const total = taxable + cgst + sgst + igst;
    const fy = financialYear(a.date);
    const c = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM sales_invoices WHERE number LIKE ?', `INV/${fy}/%`);
    const number = `INV/${fy}/${String((c?.n ?? 0) + 1).padStart(4, '0')}`;
    const r = await db.runAsync(
      `INSERT INTO sales_invoices(number,kind,customer_id,date,place_of_supply,taxable_paise,cgst_paise,sgst_paise,igst_paise,loading_charge_paise,total_paise)
       VALUES(?,'tax_invoice',?,?,?,?,?,?,?,?,?)`, number, a.customerId, a.date, pos, taxable, cgst, sgst, igst, loading, total);
    const id = r.lastInsertRowId;
    for (const x of rows)
      await db.runAsync('INSERT INTO invoice_items(invoice_id,product_id,qty_milli,rate_paise,discount_paise,taxable_paise,gst_bps) VALUES(?,?,?,?,?,?,?)',
        id, x.productId, x.qtyMilli, x.ratePaise, x.discountPaise ?? 0, x.line, x.bps);
    const jid = await post(db, {
      date: a.date, narration: `Sales invoice ${number}`, sourceType: 'invoice', sourceId: id,
      lines: lines(L(await acct(db, '1100'), total, 0), L(await acct(db, '4000'), 0, taxable),
        L(await acct(db, '2101'), 0, cgst), L(await acct(db, '2102'), 0, sgst), L(await acct(db, '2103'), 0, igst)),
    }, a.userId);
    await db.runAsync('UPDATE sales_invoices SET journal_entry_id=? WHERE id=?', jid, id);
    await audit(db, a.userId, 'create', 'sales_invoices', id, number);
    return id;
  });
}
