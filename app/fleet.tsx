import React, { useState } from 'react';
import { Btn, Card, Chips, Empty, Field, Line, Screen, useAction, C } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { addVehicleExpense, saveIncomingTrip } from '../src/services/fleet';
import { audit } from '../src/services/common';
import { formatINR, fmtQty, parseMilli, rupeesToPaise } from '../src/core/money';
import { nowIso, todayStr } from '../src/core/date';
import { can } from '../src/core/rbac';

export default function Fleet() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const { rows: vehicles } = useQuery<any>('SELECT * FROM vehicles ORDER BY reg_no');
  const { rows: sups } = useQuery<any>("SELECT id,name FROM parties WHERE type='supplier' ORDER BY name");
  const { rows: trips } = useQuery<any>('SELECT t.*, v.reg_no, p.name sn FROM incoming_trips t JOIN vehicles v ON v.id=t.vehicle_id LEFT JOIN parties p ON p.id=t.supplier_id ORDER BY t.id DESC LIMIT 15');
  const { rows: exps } = useQuery<any>('SELECT x.*, v.reg_no FROM vehicle_expenses x JOIN vehicles v ON v.id=x.vehicle_id ORDER BY x.id DESC LIMIT 10');
  const [v, setV] = useState({ reg: '', type: '', drv: '', ph: '', ins: '', permit: '', puc: '' });
  const [t, setT] = useState({ pickup: '', gross: '', tare: '', fuel: '', exp: '', odo: '' });
  const [e, setE] = useState({ cat: 'Fuel', amt: '' });
  const [vid, setVid] = useState<number | null>(null); const [sid, setSid] = useState<number | null>(null);
  const sv = (k: keyof typeof v) => (x: string) => setV(p => ({ ...p, [k]: x }));
  const st = (k: keyof typeof t) => (x: string) => setT(p => ({ ...p, [k]: x }));
  const canManage = can(user.role, 'manage_fleet');
  return (
    <Screen top={false}>
      <Empty text="Company-owned trucks only. Buyers' trucks are recorded on sales dispatches, never here." />
      {canManage && (
        <Card title="Add company vehicle">
          <Field label="Registration number" value={v.reg} onChangeText={sv('reg')} autoCapitalize="characters" />
          <Field label="Vehicle type" value={v.type} onChangeText={sv('type')} />
          <Field label="Driver" value={v.drv} onChangeText={sv('drv')} />
          <Field label="Driver phone" value={v.ph} onChangeText={sv('ph')} keyboardType="phone-pad" />
          <Field label="Insurance expiry (YYYY-MM-DD)" value={v.ins} onChangeText={sv('ins')} />
          <Field label="Permit expiry" value={v.permit} onChangeText={sv('permit')} />
          <Field label="Pollution cert. expiry" value={v.puc} onChangeText={sv('puc')} />
          <Btn label="Save vehicle" onPress={() => run(async () => {
            if (!v.reg.trim()) throw new Error('Registration number required');
            const r = await db.runAsync('INSERT INTO vehicles(reg_no,type,driver_name,driver_phone,insurance_expiry,permit_expiry,puc_expiry) VALUES(?,?,?,?,?,?,?)',
              v.reg.trim().toUpperCase(), v.type || null, v.drv || null, v.ph || null, v.ins || null, v.permit || null, v.puc || null);
            await audit(db, user.id, 'create', 'vehicles', r.lastInsertRowId);
            setV({ reg: '', type: '', drv: '', ph: '', ins: '', permit: '', puc: '' });
          })} />
        </Card>
      )}
      <Card title="Fleet">
        {vehicles.length === 0 ? <Empty text="No company vehicles" /> : vehicles.map(x => <Line key={x.id} left={`${x.reg_no} · ${x.type ?? ''}`} sub={`${x.driver_name ?? ''} ${x.driver_phone ?? ''} · odo ${x.odometer_km ?? '—'} km`} />)}
      </Card>
      {canManage && (
        <Card title="Incoming raw stone trip">
          <Chips label="Company vehicle" options={vehicles.map(x => ({ value: x.id, label: x.reg_no }))} value={vid} onChange={setVid} />
          <Chips label="Supplier / quarry" options={sups.map(x => ({ value: x.id, label: x.name }))} value={sid} onChange={setSid} />
          <Field label="Pickup location" value={t.pickup} onChangeText={st('pickup')} />
          <Field label="Gross weight (t)" value={t.gross} onChangeText={st('gross')} keyboardType="decimal-pad" />
          <Field label="Tare weight (t)" value={t.tare} onChangeText={st('tare')} keyboardType="decimal-pad" />
          <Field label="Fuel used (litres)" value={t.fuel} onChangeText={st('fuel')} keyboardType="decimal-pad" />
          <Field label="Trip expenses (₹)" value={t.exp} onChangeText={st('exp')} keyboardType="decimal-pad" />
          <Field label="Odometer (km)" value={t.odo} onChangeText={st('odo')} keyboardType="number-pad" />
          <Btn label="Save trip" onPress={() => run(async () => {
            if (!vid) throw new Error('Choose a company vehicle');
            await saveIncomingTrip(db, { vehicleId: vid, supplierId: sid, pickup: t.pickup, arrivedAt: nowIso(), grossMilli: parseMilli(t.gross), tareMilli: parseMilli(t.tare),
              fuelLitresMilli: t.fuel ? parseMilli(t.fuel) : undefined, expensePaise: t.exp ? rupeesToPaise(t.exp) : 0, odometerKm: t.odo ? parseInt(t.odo, 10) : undefined, userId: user.id });
            setT({ pickup: '', gross: '', tare: '', fuel: '', exp: '', odo: '' });
          }, 'Trip saved. Net weight = gross − tare. Link it to the purchase record for stock.')} />
        </Card>
      )}
      <Card title="Trips">
        {trips.length === 0 ? <Empty text="No trips" /> : trips.map(x => <Line key={x.id} left={`${x.reg_no} · net ${fmtQty(x.net_milli)} t`} sub={`${x.arrived_at.replace('T', ' ')} · ${x.sn ?? x.pickup_location ?? ''}`} right={x.expense_paise ? formatINR(x.expense_paise) : undefined} />)}
      </Card>
      {canManage && (
        <Card title="Vehicle expense (fuel, repair, insurance…)">
          <Chips label="Company vehicle" options={vehicles.map(x => ({ value: x.id, label: x.reg_no }))} value={vid} onChange={setVid} />
          <Chips label="Category" options={['Fuel', 'Repair', 'Insurance', 'Permit', 'Other'].map(c => ({ value: c, label: c }))} value={e.cat} onChange={c => setE(p => ({ ...p, cat: c }))} />
          <Field label="Amount (₹)" value={e.amt} onChangeText={a => setE(p => ({ ...p, amt: a }))} keyboardType="decimal-pad" />
          <Btn label="Record expense (paid from cash)" onPress={() => run(async () => {
            if (!vid) throw new Error('Choose a company vehicle');
            await addVehicleExpense(db, { vehicleId: vid, date: todayStr(), category: e.cat, amountPaise: rupeesToPaise(e.amt), userId: user.id });
            setE(p => ({ ...p, amt: '' }));
          }, 'Expense recorded')} />
          {exps.map(x => <Line key={x.id} left={`${x.reg_no} · ${x.category}`} sub={x.date} right={formatINR(x.amount_paise)} rightColor={C.bad} />)}
        </Card>
      )}
    </Screen>
  );
}
