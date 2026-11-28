import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Btn, Card, Chips, Empty, Field, Loading, Screen, useAction, C } from '../src/ui';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { exportCsv, exportPdf, REPORTS, ReportName, Row, runReport } from '../src/services/reports';
import { todayStr } from '../src/core/date';
import { fyStart } from '../src/core/fy';
import { can } from '../src/core/rbac';

export default function Reports() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const [name, setName] = useState<ReportName>('Profit & loss');
  const [from, setFrom] = useState(fyStart(todayStr())); const [to, setTo] = useState(todayStr());
  const [rows, setRows] = useState<Row[] | null>(null); const [busy, setBusy] = useState(false);
  if (!can(user.role, 'view_reports')) return <Screen top={false}><Empty text="Your role cannot view reports" /></Screen>;
  const head = rows && rows.length ? Object.keys(rows[0]) : [];
  return (
    <Screen top={false}>
      <Card title="Report">
        <Chips options={REPORTS.map(r => ({ value: r, label: r }))} value={name} onChange={n => { setName(n); setRows(null); }} />
        <Field label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} />
        <Field label="To (YYYY-MM-DD)" value={to} onChangeText={setTo} />
        <Btn label="Run report" onPress={async () => { setBusy(true); await run(async () => setRows(await runReport(db, name, from, to))); setBusy(false); }} />
        <Empty text="GST reports are for accountant review. This app does not file returns." />
      </Card>
      {busy ? <Loading /> : rows && (
        <Card title={name}>
          {rows.length === 0 ? <Empty text="No data for this period" /> : (
            <ScrollView horizontal>
              <View>
                <View style={{ flexDirection: 'row' }}>{head.map(h => <Text key={h} style={{ width: 130, color: C.accent, fontWeight: '700', paddingVertical: 4 }}>{h}</Text>)}</View>
                {rows.map((r, i) => <View key={i} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line }}>{head.map(h => <Text key={h} style={{ width: 130, color: C.text, paddingVertical: 6 }}>{String(r[h])}</Text>)}</View>)}
              </View>
            </ScrollView>
          )}
          {rows.length > 0 && <>
            <Btn kind="ghost" label="Export CSV" onPress={() => run(() => exportCsv(`${name}_${from}_${to}`, rows))} />
            <Btn kind="ghost" label="Export PDF" onPress={() => run(() => exportPdf(name, rows, from, to))} />
          </>}
        </Card>
      )}
    </Screen>
  );
}
