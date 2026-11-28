import { rupeesToPaise, formatINR, lineAmount, netWeight, parseMilli, fmtQty } from '../money';
import { computeGst, rateOn } from '../gst';
import { validateJournal, reverseJournal, trialBalance } from '../ledger';
import { dispatchStockDelta, productionResult, consumeFifo, weightedAvg } from '../inventory';
import { allocatePayment, paymentFingerprint } from '../payments';
import { partyBalance, isOverdue } from '../balances';
import { financialYear, fyStart } from '../fy';
import { convertQty } from '../units';
import { can } from '../rbac';
import { MIGRATION_001 } from '../../db/migrations/001_init';

describe('money', () => {
  test('no float drift', () => { expect(rupeesToPaise('0.10') + rupeesToPaise('0.20')).toBe(30); });
  test('Indian grouping', () => { expect(formatINR(12345678900)).toBe('₹12,34,56,789.00'); });
  test('line amount', () => { expect(lineAmount(12500, 85000)).toBe(1062500); });
  test('net weight', () => { expect(netWeight(45000, 15000)).toBe(30000); expect(() => netWeight(10, 20)).toThrow(); });
  test('milli parsing', () => { expect(parseMilli('12.5')).toBe(12500); expect(fmtQty(12500)).toBe('12.5'); expect(fmtQty(10000)).toBe('10'); });
});

describe('gst', () => {
  test('intra-state splits exactly', () => {
    const g = computeGst(100001, 500, 'Uttar Pradesh', 'uttar pradesh');
    expect(g.cgst + g.sgst).toBe(g.totalTax); expect(g.igst).toBe(0);
  });
  test('inter-state IGST', () => {
    const g = computeGst(1000000, 1800, 'Uttar Pradesh', 'Delhi');
    expect(g.igst).toBe(180000); expect(g.cgst).toBe(0);
  });
  test('effective-dated rates', () => {
    const rates = [{ hsn: '2517', rateBps: 500, effectiveFrom: '2020-01-01' }, { hsn: '2517', rateBps: 1800, effectiveFrom: '2025-01-01' }];
    expect(rateOn(rates, '2517', '2024-06-01')).toBe(500);
    expect(rateOn(rates, '2517', '2026-06-01')).toBe(1800);
    expect(() => rateOn(rates, '9999', '2026-01-01')).toThrow();
  });
});

describe('invoice totals', () => {
  test('taxable + tax = total, with discount', () => {
    const line = lineAmount(10000, 120000) - 5000;
    const g = computeGst(line, 1800, 'UP', 'UP');
    expect(g.total).toBe(line + g.cgst + g.sgst);
  });
});

describe('double entry', () => {
  const e = { date: '2026-11-26', narration: 't', lines: [{ accountId: 1, debit: 500, credit: 0 }, { accountId: 2, debit: 0, credit: 500 }] };
  test('balanced ok', () => expect(() => validateJournal(e)).not.toThrow());
  test('unbalanced rejected', () => {
    expect(() => validateJournal({ ...e, lines: [e.lines[0], { accountId: 2, debit: 0, credit: 400 }] })).toThrow(/Unbalanced/);
  });
  test('reversal nets to zero', () => {
    const rev = reverseJournal({ ...e, id: 7 }, '2026-11-27');
    const tb = trialBalance([...e.lines, ...rev.lines]);
    expect(tb.balanced).toBe(true);
    expect(tb.accounts.get(1)).toEqual({ debit: 500, credit: 500 });
  });
  test('posted journals are immutable in schema', () => {
    expect(MIGRATION_001).toMatch(/journal_no_update/); expect(MIGRATION_001).toMatch(/journal_no_delete/);
  });
});

describe('inventory & production', () => {
  test('production yield/loss', () => {
    const r = productionResult({ rawInput: 100000, crushed: 70000, dust: 20000, loss: 10000, costPaise: 900000 });
    expect(r.yieldBps).toBe(9000); expect(r.lossBps).toBe(1000); expect(r.costPerUnit).toBe(10000);
  });
  test('output+loss must equal input', () => {
    expect(() => productionResult({ rawInput: 100, crushed: 50, dust: 20, loss: 10, costPaise: 0 })).toThrow();
  });
  test('FIFO', () => {
    const r = consumeFifo([{ qty: 10000, unitCost: 10000 }, { qty: 10000, unitCost: 20000 }], 15000);
    expect(r.cost).toBe(200000); expect(r.remaining).toEqual([{ qty: 5000, unitCost: 20000 }]);
  });
  test('weighted average', () => { expect(weightedAvg(10000, 10000, 10000, 20000)).toBe(15000); });
  test('negative stock blocked', () => { expect(() => consumeFifo([{ qty: 1000, unitCost: 100 }], 2000)).toThrow(); });
  test('no weight→volume without density', () => {
    expect(() => convertQty(1000, 't', 'm3')).toThrow(/density/);
    expect(convertQty(1, 't', 'kg')).toBe(1000);
    expect(convertQty(2600, 'kg', 'm3', 2600)).toBe(1);
  });
});

describe('dispatch idempotency', () => {
  test('first save deducts', () => expect(dispatchStockDelta(0, 30000, 50000)).toBe(30000));
  test('resave same weight is no-op', () => expect(dispatchStockDelta(30000, 30000, 20000)).toBe(0));
  test('edit down returns stock', () => expect(dispatchStockDelta(30000, 25000, 20000)).toBe(-5000));
  test('edit up deducts only difference', () => expect(dispatchStockDelta(30000, 32000, 3000)).toBe(2000));
  test('insufficient stock rejected', () => expect(() => dispatchStockDelta(0, 30000, 1000)).toThrow());
});

describe('payments & balances', () => {
  test('partial payment allocation + advance', () => {
    const r = allocatePayment(1500, [{ invoiceId: 1, balance: 1000 }, { invoiceId: 2, balance: 300 }]);
    expect(r.allocations).toEqual([{ invoiceId: 1, amount: 1000 }, { invoiceId: 2, amount: 300 }]);
    expect(r.advance).toBe(200);
  });
  test('partial payment leaves remainder', () => {
    expect(allocatePayment(400, [{ invoiceId: 1, balance: 1000 }]).allocations[0].amount).toBe(400);
  });
  test('duplicate fingerprint matches', () => {
    const p = { partyId: 1, date: '2026-11-26', amount: 500, method: 'UPI', reference: 'ABC123' };
    expect(paymentFingerprint(p)).toBe(paymentFingerprint({ ...p, reference: ' abc123 ' }));
  });
  test('customer/supplier balance', () => {
    expect(partyBalance(10000, 50000, 20000)).toBe(40000);
    expect(partyBalance(0, 1000, 3000)).toBe(-2000);
    expect(isOverdue('2026-11-01', 100, '2026-11-26')).toBe(true);
    expect(isOverdue('2026-11-01', 0, '2026-11-26')).toBe(false);
  });
  test('unique payment index exists', () => { expect(MIGRATION_001).toMatch(/CREATE UNIQUE INDEX idx_payment_fp/); });
});

describe('financial year & roles', () => {
  test('FY boundaries', () => {
    expect(financialYear('2026-03-31')).toBe('2025-26'); expect(financialYear('2026-04-01')).toBe('2026-27');
    expect(fyStart('2026-11-26')).toBe('2026-04-01');
  });
  test('operator cannot approve production', () => { expect(can('operator', 'approve_production')).toBe(false); expect(can('owner', 'approve_production')).toBe(true); });
});

describe('vehicle rules', () => {
  test('fleet table only allows company ownership', () => {
    expect(MIGRATION_001).toMatch(/owner_type TEXT NOT NULL DEFAULT 'company' CHECK\(owner_type='company'\)/);
  });
  test('dispatches have no FK to company vehicles', () => {
    const block = MIGRATION_001.split('CREATE TABLE dispatches')[1].split(');')[0];
    expect(block).not.toMatch(/REFERENCES vehicles/);
  });
  test('only company vehicles have expense rows', () => {
    expect(MIGRATION_001).not.toMatch(/dispatch_expenses|customer_vehicle_expenses/);
    expect(MIGRATION_001).toMatch(/CREATE TABLE vehicle_expenses \(id INTEGER PRIMARY KEY, vehicle_id INTEGER NOT NULL REFERENCES vehicles/);
  });
  test('incoming trip net weight enforced', () => {
    expect(MIGRATION_001).toMatch(/net_milli=gross_milli-tare_milli/);
    expect(netWeight(45000, 15000)).toBe(30000);
  });
});
