import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { openAndMigrate } from './migrate';
import { seedIfEmpty } from './seed';

const Ctx = createContext<SQLiteDatabase | null>(null);
export const useDb = (): SQLiteDatabase => {
  const d = useContext(Ctx);
  if (!d) throw new Error('Database not ready');
  return d;
};

export function DbProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<SQLiteDatabase | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    (async () => { try { const d = await openAndMigrate(); await seedIfEmpty(d); setDb(d); } catch (e: any) { setErr(String(e?.message ?? e)); } })();
  }, []);
  if (err) return <View style={{ flex: 1, backgroundColor: '#121417', justifyContent: 'center', padding: 24 }}><Text style={{ color: '#ef5b5b' }}>Database error: {err}</Text></View>;
  if (!db) return <View style={{ flex: 1, backgroundColor: '#121417', justifyContent: 'center' }}><ActivityIndicator color="#f2a33a" /></View>;
  return <Ctx.Provider value={db}>{children}</Ctx.Provider>;
}
