import type { SQLiteDatabase } from 'expo-sqlite';
import { JournalEntry, JournalLine, validateJournal } from '../core/ledger';

export type Db = SQLiteDatabase;

export async function acct(db: Db, code: string): Promise<number> {
  const r = await db.getFirstAsync<{ id: number }>('SELECT id FROM accounts WHERE code=?', code);
  if (!r) throw new Error(`Account ${code} missing`);
  return r.id;
}
export const L = (accountId: number, debit: number, credit: number): JournalLine => ({ accountId, debit, credit });
/** Drops zero-amount lines so entries stay valid. */
export const lines = (...ls: JournalLine[]) => ls.filter(l => l.debit > 0 || l.credit > 0);

export async function post(db: Db, e: JournalEntry, userId?: number): Promise<number> {
  validateJournal(e);
  const r = await db.runAsync(
    'INSERT INTO journal_entries(date,narration,source_type,source_id,reverses_entry_id,posted_by) VALUES(?,?,?,?,?,?)',
    e.date, e.narration, e.sourceType ?? null, e.sourceId ?? null, e.reversesEntryId ?? null, userId ?? null);
  for (const l of e.lines)
    await db.runAsync('INSERT INTO journal_lines(entry_id,account_id,debit_paise,credit_paise) VALUES(?,?,?,?)',
      r.lastInsertRowId, l.accountId, l.debit, l.credit);
  return r.lastInsertRowId;
}

export async function reverseEntry(db: Db, entryId: number, date: string, userId?: number) {
  const h = await db.getFirstAsync<any>('SELECT * FROM journal_entries WHERE id=?', entryId);
  if (!h) throw new Error('Entry not found');
  const dup = await db.getFirstAsync<any>('SELECT id FROM journal_entries WHERE reverses_entry_id=?', entryId);
  if (dup) throw new Error('Entry already reversed');
  const ls = await db.getAllAsync<any>('SELECT * FROM journal_lines WHERE entry_id=?', entryId);
  const id = await post(db, {
    date, narration: `Reversal of #${entryId}: ${h.narration ?? ''}`, reversesEntryId: entryId,
    lines: ls.map(l => L(l.account_id, l.credit_paise, l.debit_paise)),
  }, userId);
  await audit(db, userId, 'reverse', 'journal_entries', entryId, `reversal #${id}`);
  return id;
}

export const audit = (db: Db, userId: number | undefined, action: string, entity: string, entityId?: number, detail?: string) =>
  db.runAsync('INSERT INTO audit_logs(user_id,action,entity,entity_id,detail) VALUES(?,?,?,?,?)',
    userId ?? null, action, entity, entityId ?? null, detail ?? null);

export async function setting(db: Db, key: string, def = ''): Promise<string> {
  const r = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key=?', key);
  return r?.value ?? def;
}
export const setSetting = (db: Db, key: string, value: string) =>
  db.runAsync('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value);

/** Runs fn inside one atomic transaction; any throw rolls everything back. */
export async function tx<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  let out!: T;
  await db.withTransactionAsync(async () => { out = await fn(); });
  return out;
}
