import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Db, setting } from './common';
import { formatINR, fmtQty } from '../core/money';

export async function shareInvoicePdf(db: Db, invoiceId: number) {
  const inv = await db.getFirstAsync<any>('SELECT * FROM sales_invoices WHERE id=?', invoiceId);
  if (!inv) throw new Error('Invoice not found');
  const cust = await db.getFirstAsync<any>('SELECT * FROM parties WHERE id=?', inv.customer_id);
  const items = await db.getAllAsync<any>('SELECT i.*, p.name, p.hsn, p.base_unit FROM invoice_items i JOIN products p ON p.id=i.product_id WHERE invoice_id=?', invoiceId);
  const s = async (k: string) => (await setting(db, k)) || '';
  const [bn, addr, gstin, phone, footer] = [await s('business_name'), await s('address'), await s('gstin'), await s('phone'), await s('invoice_footer')];
  const rows = items.map(i => `<tr><td>${i.name}</td><td>${i.hsn ?? ''}</td><td align="right">${fmtQty(i.qty_milli)} ${i.base_unit}</td><td align="right">${formatINR(i.rate_paise)}</td><td align="right">${(i.gst_bps / 100).toFixed(2)}%</td><td align="right">${formatINR(i.taxable_paise)}</td></tr>`).join('');
  const html = `<html><body style="font-family:sans-serif;padding:24px;font-size:13px">
<h2 style="margin:0">${bn}</h2><div>${addr}</div><div>${gstin ? 'GSTIN: ' + gstin : ''} ${phone ? ' | Ph: ' + phone : ''}</div><hr/>
<h3>TAX INVOICE ${inv.number}</h3><div>Date: ${inv.date} &nbsp; Place of supply: ${inv.place_of_supply ?? ''}</div>
<p><b>Bill to:</b> ${cust.name} ${cust.business_name ? '(' + cust.business_name + ')' : ''}<br/>${cust.address ?? ''}<br/>${cust.gstin ? 'GSTIN: ' + cust.gstin : ''}</p>
<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th>Item</th><th>HSN</th><th>Qty</th><th>Rate</th><th>GST</th><th>Taxable</th></tr>${rows}</table>
<table style="margin-top:12px;float:right">
${inv.loading_charge_paise ? `<tr><td>Loading charges</td><td align="right">${formatINR(inv.loading_charge_paise)}</td></tr>` : ''}
<tr><td>Taxable value</td><td align="right">${formatINR(inv.taxable_paise)}</td></tr>
${inv.cgst_paise ? `<tr><td>CGST</td><td align="right">${formatINR(inv.cgst_paise)}</td></tr><tr><td>SGST</td><td align="right">${formatINR(inv.sgst_paise)}</td></tr>` : ''}
${inv.igst_paise ? `<tr><td>IGST</td><td align="right">${formatINR(inv.igst_paise)}</td></tr>` : ''}
<tr><td><b>Total</b></td><td align="right"><b>${formatINR(inv.total_paise)}</b></td></tr>
<tr><td>Received</td><td align="right">${formatINR(inv.received_paise)}</td></tr>
<tr><td>Balance</td><td align="right">${formatINR(inv.total_paise - inv.received_paise)}</td></tr></table>
<div style="clear:both;margin-top:40px;font-size:11px;color:#555">${footer}</div></body></html>`;
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
}
