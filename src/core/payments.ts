import { Paise } from './money';

export interface Allocation { invoiceId: number; amount: Paise }

export function allocatePayment(amount: Paise, dues: { invoiceId: number; balance: Paise }[]) {
  let left = amount; const allocations: Allocation[] = [];
  for (const d of dues) {
    if (left <= 0) break;
    const a = Math.min(left, d.balance);
    if (a > 0) { allocations.push({ invoiceId: d.invoiceId, amount: a }); left -= a; }
  }
  return { allocations, advance: left };
}

export const paymentFingerprint = (p: { partyId: number; date: string; amount: Paise; method: string; reference?: string }) =>
  [p.partyId, p.date, p.amount, p.method, (p.reference ?? '').trim().toLowerCase()].join('|');
