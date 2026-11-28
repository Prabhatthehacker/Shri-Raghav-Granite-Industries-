import { Paise } from './money';

export interface JournalLine { accountId: number; debit: Paise; credit: Paise }
export interface JournalEntry {
  date: string; narration: string; lines: JournalLine[];
  sourceType?: string; sourceId?: number; reversesEntryId?: number;
}

export function validateJournal(e: JournalEntry): void {
  if (e.lines.length < 2) throw new Error('Journal needs at least two lines');
  let dr = 0, cr = 0;
  for (const l of e.lines) {
    if (!Number.isInteger(l.debit) || !Number.isInteger(l.credit)) throw new Error('Amounts must be integer paise');
    if (l.debit < 0 || l.credit < 0) throw new Error('Negative amounts not allowed');
    if ((l.debit > 0) === (l.credit > 0)) throw new Error('Each line must have exactly one of debit/credit');
    dr += l.debit; cr += l.credit;
  }
  if (dr !== cr) throw new Error(`Unbalanced journal: Dr ${dr} ≠ Cr ${cr}`);
}

/** Posted entries are never edited/deleted: reverse by swapping sides. */
export const reverseJournal = (orig: JournalEntry & { id: number }, date: string): JournalEntry => ({
  date, narration: `Reversal of #${orig.id}: ${orig.narration}`,
  lines: orig.lines.map(l => ({ accountId: l.accountId, debit: l.credit, credit: l.debit })),
  reversesEntryId: orig.id, sourceType: orig.sourceType, sourceId: orig.sourceId,
});

export function trialBalance(rows: { accountId: number; debit: Paise; credit: Paise }[]) {
  const t = new Map<number, { debit: Paise; credit: Paise }>();
  for (const r of rows) {
    const c = t.get(r.accountId) ?? { debit: 0, credit: 0 };
    c.debit += r.debit; c.credit += r.credit; t.set(r.accountId, c);
  }
  const totalDr = [...t.values()].reduce((s, x) => s + x.debit, 0);
  const totalCr = [...t.values()].reduce((s, x) => s + x.credit, 0);
  return { accounts: t, totalDr, totalCr, balanced: totalDr === totalCr };
}
