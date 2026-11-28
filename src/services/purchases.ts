import { Db, acct, L, lines, post, audit, setting, tx } from './common';
import { computeGst } from '../core/gst';
import { lineAmount } from '../core/money';
import { move } from './stock';

export async function createPurchase(db: Db, a: {
  supplierId: number; invoiceNo?: string; date: string; dueDate?: string;
  items: { productId: number; qtyMilli: number; ratePaise: number; gstBps: number }[]; userId?: number;
}): Promise<number> {
  if (!a.items.length) throw new Error('Add at least one item');
  return tx(db, async () => {
    const seller = (await setting(db, 'state')).trim();
    if (!seller) throw new Error('Set your business state in Settings first');
    const sup = await db.getFirstAsync<any>("SELECT * FROM parties WHERE id=? AND type='supplier'", a.supplierId);
    if (!sup) throw new Error('Supplier not found');
    const pos = (sup.state || seller) as string;
    let taxable = 0, cgst = 0, sgst = 0, igst = 0, rawVal = 0, finVal = 0;
    const rows: any[] = [];
    for (const it of a.items) {
      if (it.qtyMilli <= 0) throw new Error('Quantity must be positive');
      const p = await db.getFirstAsync<any>('SELECT * FROM products WHERE id=?', it.productId);
      if (!p) throw new Error('Product not found');
      const line = lineAmount(it.qtyMilli, it.ratePaise);
      const g = computeGst(line, it.gstBps, seller, pos);
      taxable += line; cgst += g.cgst; sgst += g.sgst; igst += g.igst;
      if (p.category === 'raw_stone') rawVal += line; else finVal += line;
      rows.push({ ...it, line });
    }
    const gst = cgst + sgst + igst, total = taxable + gst;
    const r = await db.runAsync('INSERT INTO purchases(supplier_id,invoice_no,date,due_date,taxable_paise,gst_paise,total_paise) VALUES(?,?,?,?,?,?,?)',
      a.supplierId, a.invoiceNo?.trim() || null, a.date, a.dueDate || null, taxable, gst, total);
    const id = r.lastInsertRowId;
    for (const x of rows) {
      await db.runAsync('INSERT INTO purchase_items(purchase_id,product_id,qty_milli,rate_paise,gst_bps,taxable_paise) VALUES(?,?,?,?,?,?)', id, x.productId, x.qtyMilli, x.ratePaise, x.gstBps, x.line);
      await move(db, { productId: x.productId, at: a.date + 'T00:00', kind: 'inward', qty: x.qtyMilli, unitCost: x.ratePaise, sourceType: 'purchase', sourceId: id, batchRef: a.invoiceNo });
    }
    const jid = await post(db, {
      date: a.date, narration: `Purchase ${a.invoiceNo ?? '#' + id}`, sourceType: 'purchase', sourceId: id,
      lines: lines(L(await acct(db, '1210'), rawVal, 0), L(await acct(db, '1200'), finVal, 0),
        L(await acct(db, '1301'), cgst, 0), L(await acct(db, '1302'), sgst, 0), L(await acct(db, '1303'), igst, 0),
        L(await acct(db, '2000'), 0, total)),
    }, a.userId);
    await db.runAsync('UPDATE purchases SET journal_entry_id=? WHERE id=?', jid, id);
    await audit(db, a.userId, 'create', 'purchases', id);
    return id;
  });
}
