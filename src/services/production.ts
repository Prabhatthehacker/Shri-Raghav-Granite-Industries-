import { Db, acct, L, lines, post, audit, tx } from './common';
import { avgCost, move, stockOf } from './stock';
import { lineAmount } from '../core/money';
import { productionResult } from '../core/inventory';
import { can, Role } from '../core/rbac';

export interface BatchInput {
  batchNo: string; at: string; machineId?: number | null; operator?: string; shift?: string;
  rawMilli: number; crushedMilli: number; dustMilli: number;
  electricityPaise: number; dieselPaise: number; labourPaise: number;
  hoursMilli?: number; downtimeMin?: number; notes?: string;
}

export async function saveBatch(db: Db, b: BatchInput) {
  const loss = b.rawMilli - b.crushedMilli - b.dustMilli;
  if (b.rawMilli <= 0) throw new Error('Raw stone input must be greater than zero');
  if (loss < 0) throw new Error('Output exceeds raw stone input');
  await db.runAsync(
    `INSERT INTO production_batches(batch_no,at,machine_id,operator,shift,raw_input_milli,crushed_milli,dust_milli,loss_milli,electricity_paise,diesel_paise,labour_paise,hours_milli,downtime_min,notes)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    b.batchNo, b.at, b.machineId ?? null, b.operator ?? null, b.shift ?? null, b.rawMilli, b.crushedMilli, b.dustMilli, loss,
    b.electricityPaise, b.dieselPaise, b.labourPaise, b.hoursMilli ?? 0, b.downtimeMin ?? 0, b.notes ?? null);
}

async function productId(db: Db, cat: string) {
  const r = await db.getFirstAsync<{ id: number }>('SELECT id FROM products WHERE category=? ORDER BY id LIMIT 1', cat);
  if (!r) throw new Error(`No product for category ${cat}`);
  return r.id;
}

/** Approval moves raw stone out and finished goods in — all or nothing. */
export async function approveBatch(db: Db, id: number, user: { id: number; role: Role }) {
  if (!can(user.role, 'approve_production')) throw new Error('Your role cannot approve production');
  await tx(db, async () => {
    const b = await db.getFirstAsync<any>('SELECT * FROM production_batches WHERE id=?', id);
    if (!b) throw new Error('Batch not found');
    if (b.status !== 'pending') throw new Error(`Batch already ${b.status}`);
    const raw = await productId(db, 'raw_stone'), cr = await productId(db, 'crushed_stone'), du = await productId(db, 'stone_dust');
    if (b.raw_input_milli > (await stockOf(db, raw))) throw new Error('Insufficient raw stone stock');
    const avg = await avgCost(db, raw);
    const rawCost = lineAmount(b.raw_input_milli, avg);
    const conv = b.electricity_paise + b.diesel_paise + b.labour_paise;
    const total = rawCost + conv;
    const out = b.crushed_milli + b.dust_milli;
    if (out <= 0) throw new Error('No finished output to receive');
    const r = productionResult({ rawInput: b.raw_input_milli, crushed: b.crushed_milli, dust: b.dust_milli, loss: b.loss_milli, costPaise: total });
    await move(db, { productId: raw, at: b.at, kind: 'production_out', qty: b.raw_input_milli, unitCost: avg, sourceType: 'production', sourceId: id, batchRef: b.batch_no });
    if (b.crushed_milli > 0) await move(db, { productId: cr, at: b.at, kind: 'production_in', qty: b.crushed_milli, unitCost: r.costPerUnit, sourceType: 'production', sourceId: id, batchRef: b.batch_no });
    if (b.dust_milli > 0) await move(db, { productId: du, at: b.at, kind: 'production_in', qty: b.dust_milli, unitCost: r.costPerUnit, sourceType: 'production', sourceId: id, batchRef: b.batch_no });
    // Capitalise: raw stone cost leaves raw inventory; conversion costs (already expensed when incurred) are absorbed into finished goods.
    const jid = await post(db, {
      date: b.at.slice(0, 10), narration: `Production ${b.batch_no}`, sourceType: 'production', sourceId: id,
      lines: lines(L(await acct(db, '1200'), total, 0), L(await acct(db, '1210'), 0, rawCost), L(await acct(db, '5900'), 0, conv)),
    }, user.id);
    if (b.machine_id) await db.runAsync('UPDATE machines SET hours_milli=hours_milli+? WHERE id=?', b.hours_milli, b.machine_id);
    await db.runAsync("UPDATE production_batches SET status='approved', approved_by=? WHERE id=?", user.id, id);
    await audit(db, user.id, 'approve', 'production_batches', id, `journal #${jid}`);
  });
}

export async function rejectBatch(db: Db, id: number, user: { id: number; role: Role }) {
  if (!can(user.role, 'approve_production')) throw new Error('Your role cannot reject production');
  const r = await db.runAsync("UPDATE production_batches SET status='rejected', approved_by=? WHERE id=? AND status='pending'", user.id, id);
  if (!r.changes) throw new Error('Only pending batches can be rejected');
  await audit(db, user.id, 'reject', 'production_batches', id);
}
