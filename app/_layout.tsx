import React, { useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DbProvider, useDb } from '../src/db/DbProvider';
import { useQuery } from '../src/db/useQuery';
import { useAuth, useData } from '../src/state/store';
import { createUser, verifyPin } from '../src/state/auth';
import { Btn, C, Card, Chips, ErrorText, Field, H, Screen } from '../src/ui';

function Lock() {
  const db = useDb();
  const login = useAuth(s => s.login);
  const bump = useData(s => s.bump);
  const { rows: users } = useQuery<{ id: number; name: string; role: string }>('SELECT id,name,role FROM users WHERE active=1 ORDER BY id');
  const [uid, setUid] = useState<number | null>(null);
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const first = users.length === 0;
  const go = async () => {
    try {
      setErr(null);
      if (first) { await createUser(db, name, 'owner', pin); bump(); setPin(''); return; }
      const id = uid ?? users[0].id;
      login(await verifyPin(db, id, pin));
    } catch (e: any) { setErr(String(e.message ?? e)); }
  };
  return (
    <Screen>
      <H>Shri Raghav Granite Industries</H>
      <Card title={first ? 'Create owner account' : 'Unlock'}>
        {first ? <Field label="Your name" value={name} onChangeText={setName} /> : (
          <Chips label="User" options={users.map(u => ({ value: u.id, label: `${u.name} (${u.role})` }))} value={uid ?? users[0]?.id} onChange={setUid} />
        )}
        <Field label={first ? 'Choose a 4–8 digit PIN' : 'PIN'} value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={8} />
        <ErrorText text={err} />
        <Btn label={first ? 'Create & enter' : 'Unlock'} onPress={go} />
      </Card>
    </Screen>
  );
}

function Gate() {
  const user = useAuth(s => s.user);
  if (!user) return <Lock />;
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="parties" options={{ title: 'Customers & suppliers' }} />
      <Stack.Screen name="purchases" options={{ title: 'Purchases' }} />
      <Stack.Screen name="payments" options={{ title: 'Payments' }} />
      <Stack.Screen name="fleet" options={{ title: 'Company fleet' }} />
      <Stack.Screen name="machines" options={{ title: 'Machines' }} />
      <Stack.Screen name="reports" options={{ title: 'Reports & GST' }} />
      <Stack.Screen name="vault" options={{ title: 'FileVault' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="dispatch" options={{ title: 'Dispatch' }} />
    </Stack>
  );
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <DbProvider><Gate /></DbProvider>
    </SafeAreaProvider>
  );
}
