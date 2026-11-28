import { Db, acct, L, post, audit, tx } from './common';
import { allocatePayment, paymentFingerprint } from '../core/payments';
import { can, Role } from '../core/rbac';

export async function recordPayment(db: Db, p: {
  partyId: number; direction: 'received' | 'paid'; date: string; amountPaise: number; method: string;
  reference?: string; notes?: string; userId?: number; allowDuplicate?: boolean;
}): Promise<number> {
  if (!(p.amountPaise > 0)) throw new Error('Amount must be greater than zero');
  return tx(db, async () => {
    const ref = (p.reference ?? '').trim();
    const fp = paymentFingerprint({ partyId: p.partyId, date: p.date, amount: p.amountPaise, method: p.method, reference: ref });
    if (ref) {
      if (await db.getFirstAsync('SELECT id FROM payments WHERE fingerprint=?', fp)) throw new Error('Duplicate payment: same party, date, amount, method and reference already recorded');
    } else if (!p.allowDuplicate) {
      if (await db.getFirstAsync("SELECT id FROM payments WHERE party_id=? AND date=? AND amount_paise=? AND method=? AND direction=? AND COALESCE(reference,'')=''",
        p.partyId, p.date, p.amountPaise, p.method, p.direction))
        throw new Error('Possible duplicate: an identical payment without reference exists today. Add a reference to proceed.');
    }
    const party = await db.getFirstAsync<any>('SELECT * FROM parties WHERE id=?', p.partyId);
    if (!party) throw new Error('Party not found');
    if ((p.direction === 'received') !== (party.type === 'customer')) throw new Error('Direction does not match party type');
    const r = await db.runAsync('INSERT INTO payments(party_id,direction,date,amount_paise,method,reference,notes,fingerprint) VALUES(?,?,?,?,?,?,?,?)',
      p.partyId, p.direction, p.date, p.amountPaise, p.method, ref || null, p.notes ?? null, ref ? fp : null);
    const pid = r.lastInsertRowId;
    const received = p.direction === 'received';
    const dues = received
      ? await db.getAllAsync<{ invoiceId: number; balance: number }>("SELECT id AS invoiceId, total_paise-received_paise AS balance FROM sales_invoices WHERE customer_id=? AND kind='tax_invoice' AND total_paise>received_paise ORDER BY date,id", p.partyId)
      : await db.getAllAsync<{ invoiceId: number; balance: number }>('SELECT id AS invoiceId, total_paise-paid_paise AS balance FROM purchases WHERE supplier_id=? AND total_paise>paid_paise ORDER BY date,id', p.partyId);
    const { allocations } = allocatePayment(p.amountPaise, dues);
    for (const a of allocations) {
      if (received) {
        await db.runAsync('INSERT INTO payment_allocations(payment_id,invoice_id,amount_paise) VALUES(?,?,?)', pid, a.invoiceId, a.amount);
        await db.runAsync('UPDATE sales_invoices SET received_paise=received_paise+? WHERE id=?', a.amount, a.invoiceId);
      } else {
        await db.runAsync('INSERT INTO payment_allocations(payment_id,purchase_id,amount_paise) VALUES(?,?,?)', pid, a.invoiceId, a.amount);
        await db.runAsync('UPDATE purchases SET paid_paise=paid_paise+? WHERE id=?', a.amount, a.invoiceId);
      }
    }
    const money = await acct(db, p.method.toLowerCase() === 'cash' ? '1000' : '1010');
    const party_acct = await acct(db, received ? '1100' : '2000');
    const jid = await post(db, {
      date: p.date, narration: `Payment ${received ? 'received from' : 'paid to'} ${party.name} (${p.method})`, sourceType: 'payment', sourceId: pid,
      lines: received ? [L(money, p.amountPaise, 0), L(party_acct, 0, p.amountPaise)] : [L(party_acct, p.amountPaise, 0), L(money, 0, p.amountPaise)],
    }, p.userId);
    await db.runAsync('UPDATE payments SET journal_entry_id=? WHERE id=?', jid, pid);
    await audit(db, p.userId, 'create', 'payments', pid);
    return pid;
  });
}

/** Verification is always an explicit, role-gated human action. */
export async function verifyPayment(db: Db, id: number, user: { id: number; role: Role }) {
  if (!can(user.role, 'verify_payment')) throw new Error('Your role cannot verify payments');
  await db.runAsync('UPDATE payments SET verified=1, verified_by=? WHERE id=?', user.id, id);
  await audit(db, user.id, 'verify', 'payments', id);
}
