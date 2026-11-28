import React, { useState } from 'react';
import { Btn, Card, Chips, Empty, Field, Line, Screen, useAction, C } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { acct, audit, L, post, tx } from '../src/services/common';
import { formatINR, fmtQty, rupeesToPaise } from '../src/core/money';
import { todayStr } from '../src/core/date';
import { can } from '../src/core/rbac';

export default function Machines() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows } = useQuery<any>('SELECT * FROM machines ORDER BY code');
  const { rows: hist } = useQuery<any>('SELECT m.*, c.code FROM machine_maintenance m JOIN machines c ON c.id=m.machine_id ORDER BY m.id DESC LIMIT 15');
  const [m, setM] = useState({ code: '', name: '', next: '' });
  const [s, setS] = useState({ desc: '', parts: '', cost: '', next: '' });
  const [mid, setMid] = useState<number | null>(null);
  const ok = can(user.role, 'manage_fleet');
  return (
    <Screen top={false}>
      {ok && (
        <Card title="Add crusher machine">
          <Field label="Machine ID" value={m.code} onChangeText={x => setM(p => ({ ...p, code: x }))} />
          <Field label="Name / model" value={m.name} onChangeText={x => setM(p => ({ ...p, name: x }))} />
          <Field label="Next service date (YYYY-MM-DD)" value={m.next} onChangeText={x => setM(p => ({ ...p, next: x }))} />
          <Btn label="Save machine" onPress={() => run(async () => {
            if (!m.code.trim() || !m.name.trim()) throw new Error('ID and name required');
            await db.runAsync('INSERT INTO machines(code,name,next_service_date) VALUES(?,?,?)', m.code.trim(), m.name.trim(), m.next || null);
            setM({ code: '', name: '', next: '' });
          })} />
        </Card>
      )}
      <Card title="Machines">
        {rows.length === 0 ? <Empty text="No machines" /> : rows.map(x => <Line key={x.id} left={`${x.code} · ${x.name}`} sub={`${fmtQty(x.hours_milli)} h run${x.next_service_date ? ' · next service ' + x.next_service_date : ''}`} />)}
      </Card>
      {ok && (
        <Card title="Record service / repair">
          <Chips label="Machine" options={rows.map(x => ({ value: x.id, label: x.code }))} value={mid} onChange={setMid} />
          <Field label="Work done" value={s.desc} onChangeText={x => setS(p => ({ ...p, desc: x }))} />
          <Field label="Spare parts" value={s.parts} onChangeText={x => setS(p => ({ ...p, parts: x }))} />
          <Field label="Cost (₹)" value={s.cost} onChangeText={x => setS(p => ({ ...p, cost: x }))} keyboardType="decimal-pad" />
          <Field label="Next service date" value={s.next} onChangeText={x => setS(p => ({ ...p, next: x }))} />
          <Btn label="Save (cost paid from cash)" onPress={() => run(async () => {
            if (!mid) throw new Error('Choose a machine');
            const cost = s.cost ? rupeesToPaise(s.cost) : 0;
            await tx(db, async () => {
              let jid: number | null = null;
              if (cost > 0) jid = await post(db, { date: todayStr(), narration: `Machine repair/service ${s.desc}`, sourceType: 'machine_maintenance',
                lines: [L(await acct(db, '5500'), cost, 0), L(await acct(db, '1000'), 0, cost)] }, user.id);
              const r = await db.runAsync('INSERT INTO machine_maintenance(machine_id,date,description,spare_parts,cost_paise,journal_entry_id) VALUES(?,?,?,?,?,?)', mid, todayStr(), s.desc || null, s.parts || null, cost, jid);
              if (s.next) await db.runAsync('UPDATE machines SET next_service_date=? WHERE id=?', s.next, mid);
              await audit(db, user.id, 'create', 'machine_maintenance', r.lastInsertRowId);
            });
            setS({ desc: '', parts: '', cost: '', next: '' });
          }, 'Service recorded')} />
        </Card>
      )}
      <Card title="Service history">
        {hist.map(h => <Line key={h.id} left={`${h.code} · ${h.description ?? ''}`} sub={`${h.date} ${h.spare_parts ?? ''}`} right={formatINR(h.cost_paise)} rightColor={C.bad} />)}
      </Card>
    </Screen>
  );
}
