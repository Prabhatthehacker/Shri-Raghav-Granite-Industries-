export const QTY_EXPR = `COALESCE(SUM(CASE WHEN kind IN ('inward','production_in','return') THEN qty_milli WHEN kind IN ('outward','production_out') THEN -qty_milli ELSE qty_milli END),0)`;
export const AVG_COST_EXPR = (pid: string) =>
  `COALESCE((SELECT SUM(qty_milli*unit_cost_paise)/NULLIF(SUM(qty_milli),0) FROM stock_movements WHERE product_id=${pid} AND kind IN ('inward','production_in') AND qty_milli>0),0)`;
export const STOCK_SQL = `
SELECT p.id, p.name, p.category, p.base_unit, p.low_stock_milli,
  (SELECT ${QTY_EXPR} FROM stock_movements WHERE product_id=p.id) AS qty,
  ${AVG_COST_EXPR('p.id')} AS avg_cost
FROM products p ORDER BY p.id`;
