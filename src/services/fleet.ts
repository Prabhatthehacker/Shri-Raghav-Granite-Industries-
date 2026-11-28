import { Db, acct, L, post, audit, tx } from './common';
import { netWeight } from '../core/money';

/** Company-owned vehicles only. Expenses here are real company expenses. */
export async function addVehicleExpense(db: Db, a: { vehicleId: number; date: string; category: string; amountPaise: number; note?: string; accountCode?: string; fromCash?: boolean; userId?: number }) {
  if (!(a.amountPaise > 0)) throw new Error('Amount must be greater than zero');
  return tx(db, async () => {
    const v = await db.getFirstAsync('SELECT id FROM vehicles WHERE id=?', a.vehicleId);
    if (!v) throw new Error('Company vehicle not found');
    const jid = await post(db, {
      date: a.date, narration: `Vehicle expense: ${a.category}`, sourceType: 'vehicle_expense',
      lines: [L(await acct(db, a.accountCode ?? '5400'), a.amountPaise, 0), L(await acct(db, a.fromCash === false ? '1010' : '1000'), 0, a.amountPaise)],
    }, a.userId);
    const r = await db.runAsync('INSERT INTO vehicle_expenses(vehicle_id,date,category,amount_paise,note,journal_entry_id) VALUES(?,?,?,?,?,?)',
      a.vehicleId, a.date, a.category, a.amountPaise, a.note ?? null, jid);
    await audit(db, a.userId, 'create', 'vehicle_expenses', r.lastInsertRowId);
  });
}

export async function saveIncomingTrip(db: Db, t: {
  vehicleId: number; supplierId?: number | null; pickup?: string; arrivedAt: string; grossMilli: number; tareMilli: number;
  fuelLitresMilli?: number; expensePaise?: number; odometerKm?: number; purchaseId?: number | null; userId?: number;
}) {
  const net = netWeight(t.grossMilli, t.tareMilli);
  return tx(db, async () => {
    const r = await db.runAsync(
      `INSERT INTO incoming_trips(vehicle_id,supplier_id,purchase_id,pickup_location,arrived_at,gross_milli,tare_milli,net_milli,fuel_litres_milli,expense_paise,odometer_km)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      t.vehicleId, t.supplierId ?? null, t.purchaseId ?? null, t.pickup ?? null, t.arrivedAt, t.grossMilli, t.tareMilli, net,
      t.fuelLitresMilli ?? null, t.expensePaise ?? 0, t.odometerKm ?? null);
    if (t.odometerKm) await db.runAsync('UPDATE vehicles SET odometer_km=MAX(COALESCE(odometer_km,0),?) WHERE id=?', t.odometerKm, t.vehicleId);
    if ((t.expensePaise ?? 0) > 0)
      await addVehicleExpense(db, { vehicleId: t.vehicleId, date: t.arrivedAt.slice(0, 10), category: 'Trip expense', amountPaise: t.expensePaise!, note: `Trip #${r.lastInsertRowId}`, userId: t.userId });
    return r.lastInsertRowId;
  });
}
