import * as SQLite from 'expo-sqlite';
import { MIGRATION_001 } from './migrations/001_init';

export const DB_NAME = 'srgi.db';
const MIGRATIONS: { v: number; sql: string }[] = [{ v: 1, sql: MIGRATION_001 }];

export async function openAndMigrate() {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (const m of MIGRATIONS.filter(m => m.v > current)) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(m.sql);
      await db.execAsync(`PRAGMA user_version = ${m.v}`);
    });
  }
  return db;
}
