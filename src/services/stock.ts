import { Db, audit } from './common';
import { QTY_EXPR } from '../db/queries';

export async function stockOf(db: Db, productId: number): Promise<number> {
  const r = await db.getFirstAsync<{ q: number }>(`SELECT ${QTY_EXPR} AS q FROM stock_movements WHERE product_id=?`, productId);
  return r?.q ?? 0;
}

/** Weighted-average cost, paise per whole unit. */
export async function avgCost(db: Db, productId: number): Promise<number> {
  const r = await db.getFirstAsync<{ a: number }>(
    `SELECT SUM(qty_milli*unit_cost_paise)/NULLIF(SUM(qty_milli),0) AS a FROM stock_movements WHERE product_id=? AND kind IN ('inward','production_in') AND qty_milli>0`, productId);
  return Math.round(r?.a ?? 0);
}

export async function move(db: Db, m: {
  productId: number; at: string; kind: 'inward' | 'outward' | 'adjustment' | 'production_in' | 'production_out' | 'return';
  qty: number; unitCost?: number; sourceType?: string; sourceId?: number; batchRef?: string; note?: string;
}) {
  await db.runAsync(
    'INSERT INTO stock_movements(product_id,at,kind,qty_milli,unit_cost_paise,batch_ref,source_type,source_id,note) VALUES(?,?,?,?,?,?,?,?,?)',
    m.productId, m.at, m.kind, m.qty, m.unitCost ?? 0, m.batchRef ?? null, m.sourceType ?? null, m.sourceId ?? null, m.note ?? null);
}

export async function adjustStock(db: Db, productId: number, deltaMilli: number, at: string, note: string, userId?: number) {
  if (deltaMilli === 0) throw new Error('Adjustment is zero');
  await db.withTransactionAsync(async () => {
    const cur = await stockOf(db, productId);
    if (cur + deltaMilli < 0) throw new Error('Adjustment would make stock negative');
    await move(db, { productId, at, kind: 'adjustment', qty: deltaMilli, unitCost: 0, note });
    await audit(db, userId, 'stock_adjust', 'products', productId, `${deltaMilli} milli: ${note}`);
  });
}
