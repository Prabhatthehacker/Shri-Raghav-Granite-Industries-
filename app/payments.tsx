import React, { useState } from 'react';
import { Btn, Card, Chips, Empty, Field, Line, Screen, useAction, C } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { recordPayment, verifyPayment } from '../src/services/payments';
import { formatINR, rupeesToPaise } from '../src/core/money';
import { todayStr } from '../src/core/date';
import { can } from '../src/core/rbac';

const METHODS = ['Cash', 'UPI', 'Bank transfer', 'Cheque', 'Card', 'Other'];
export default function Payments() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows } = useQuery<any>('SELECT y.*, p.name pn FROM payments y JOIN parties p ON p.id=y.party_id ORDER BY y.id DESC LIMIT 30');
  const { rows: parties } = useQuery<any>('SELECT id,name,type FROM parties ORDER BY type,name');
  const [pid, setPid] = useState<number | null>(null); const [method, setMethod] = useState('Cash');
  const [amt, setAmt] = useState(''); const [ref, setRef] = useState(''); const [notes, setNotes] = useState('');
  const party = parties.find(p => p.id === pid);
  return (
    <Screen top={false}>
      {can(user.role, 'record_payment') && (
        <Card title="Record payment (auto-allocated to oldest open documents)">
          <Chips label="Party" options={parties.map(p => ({ value: p.id, label: `${p.name} (${p.type === 'customer' ? 'cust' : 'supp'})` }))} value={pid} onChange={setPid} />
          <Chips label="Method" options={METHODS.map(m => ({ value: m, label: m }))} value={method} onChange={setMethod} />
          <Field label="Amount (₹)" value={amt} onChangeText={setAmt} keyboardType="decimal-pad" />
          <Field label="Reference (UTR / cheque no.)" value={ref} onChangeText={setRef} />
          <Field label="Notes" value={notes} onChangeText={setNotes} />
          <Btn label={party?.type === 'supplier' ? 'Record payment made' : 'Record payment received'} onPress={() => run(async () => {
            if (!party) throw new Error('Choose a party');
            await recordPayment(db, { partyId: party.id, direction: party.type === 'customer' ? 'received' : 'paid', date: todayStr(), amountPaise: rupeesToPaise(amt), method, reference: ref, notes, userId: user.id });
            setAmt(''); setRef(''); setNotes('');
          }, 'Payment recorded (unverified until an accountant/owner verifies it)')} />
        </Card>
      )}
      <Card title="Payments">
        {rows.length === 0 ? <Empty text="No payments yet" /> : rows.map(r => (
          <React.Fragment key={r.id}>
            <Line left={`${r.pn} · ${r.direction}`} sub={`${r.date} · ${r.method}${r.reference ? ' · ' + r.reference : ''} · ${r.verified ? 'verified' : 'unverified'}`} right={formatINR(r.amount_paise)} rightColor={r.direction === 'received' ? C.good : C.bad} />
            {!r.verified && can(user.role, 'verify_payment') && <Btn small kind="ghost" label="Mark verified" onPress={() => run(() => verifyPayment(db, r.id, user))} />}
          </React.Fragment>
        ))}
      </Card>
    </Screen>
  );
}
