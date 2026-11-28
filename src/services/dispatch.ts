import { Db, acct, L, lines, post, audit, tx } from './common';
import { netWeight, lineAmount } from '../core/money';
import { dispatchStockDelta } from '../core/inventory';
import { avgCost, move, stockOf } from './stock';

export interface DispatchInput {
  id?: number; invoiceId: number; customerId: number; productId: number;
  customerVehicleNo: string; driverName?: string; driverPhone?: string;
  loadedAt: string; grossMilli: number; tareMilli: number; userId?: number;
}

/** Buyer-owned truck: stored as plain text on the dispatch only. Never touches the company fleet or company expenses. */
export async function saveDispatch(db: Db, d: DispatchInput) {
  if (!d.customerVehicleNo.trim()) throw new Error('Customer vehicle registration number required');
  const net = netWeight(d.grossMilli, d.tareMilli);
  const veh = d.customerVehicleNo.trim().toUpperCase();
  return tx(db, async () => {
    let id = d.id, already = 0;
    if (id) {
      const row = await db.getFirstAsync<{ stock_deducted_milli: number }>('SELECT stock_deducted_milli FROM dispatches WHERE id=?', id);
      if (!row) throw new Error('Dispatch not found');
      already = row.stock_deducted_milli;
      await db.runAsync(`UPDATE dispatches SET customer_vehicle_no=?,driver_name=?,driver_phone=?,loaded_at=?,gross_milli=?,tare_milli=?,net_milli=?,status='dispatched' WHERE id=?`,
        veh, d.driverName ?? null, d.driverPhone ?? null, d.loadedAt, d.grossMilli, d.tareMilli, net, id);
    } else {
      const r = await db.runAsync(
        `INSERT INTO dispatches(invoice_id,customer_id,product_id,customer_vehicle_no,driver_name,driver_phone,loaded_at,gross_milli,tare_milli,net_milli,status)
         VALUES(?,?,?,?,?,?,?,?,?,?,'dispatched')`,
        d.invoiceId, d.customerId, d.productId, veh, d.driverName ?? null, d.driverPhone ?? null, d.loadedAt, d.grossMilli, d.tareMilli, net);
      id = r.lastInsertRowId;
    }
    const delta = dispatchStockDelta(already, net, await stockOf(db, d.productId)); // throws → rollback
    if (delta !== 0) {
      const avg = await avgCost(db, d.productId);
      await move(db, { productId: d.productId, at: d.loadedAt, kind: delta > 0 ? 'outward' : 'return', qty: Math.abs(delta), unitCost: avg,
        sourceType: 'dispatch', sourceId: id, note: delta > 0 ? 'Dispatch' : 'Dispatch edit: stock returned' });
      await db.runAsync('UPDATE dispatches SET stock_deducted_milli=? WHERE id=?', net, id);
      const cogs = lineAmount(Math.abs(delta), avg);
      if (cogs > 0) {
        const a = await acct(db, '5000'), inv = await acct(db, '1200');
        await post(db, {
          date: d.loadedAt.slice(0, 10), narration: `Dispatch #${id} cost of goods`, sourceType: 'dispatch', sourceId: id,
          lines: delta > 0 ? [L(a, cogs, 0), L(inv, 0, cogs)] : [L(inv, cogs, 0), L(a, 0, cogs)],
        }, d.userId);
      }
    }
    await audit(db, d.userId, d.id ? 'edit' : 'create', 'dispatches', id, `${veh} net ${net}`);
    return id!;
  });
}
