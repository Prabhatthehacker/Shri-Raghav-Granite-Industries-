import React from 'react';
import { router } from 'expo-router';
import { Btn, Card, H, Screen } from '../../src/ui';
import { useAuth } from '../../src/state/store';

const ITEMS: [string, string][] = [
  ['Customers & suppliers', '/parties'], ['Purchases', '/purchases'], ['Payments', '/payments'],
  ['Company fleet & incoming trips', '/fleet'], ['Machines & maintenance', '/machines'],
  ['Reports & GST', '/reports'], ['FileVault documents', '/vault'], ['Settings, users & backup', '/settings'],
];
export default function More() {
  const { user, logout } = useAuth();
  return (
    <Screen>
      <H>More</H>
      <Card title={`Signed in: ${user?.name} (${user?.role})`}>
        {ITEMS.map(([l, p]) => <Btn key={p} kind="ghost" label={l} onPress={() => router.push(p as any)} />)}
        <Btn kind="danger" label="Lock app" onPress={logout} />
      </Card>
    </Screen>
  );
}
