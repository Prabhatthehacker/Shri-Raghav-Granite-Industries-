import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import type { SQLiteDatabase } from 'expo-sqlite';
import { DB_NAME } from '../db/migrate';

const dbPath = () => `${FileSystem.documentDirectory}SQLite/${DB_NAME}`;

export async function backupDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE);');
  const dir = `${FileSystem.documentDirectory}backups/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const dest = `${dir}srgi-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
  await FileSystem.copyAsync({ from: dbPath(), to: dest });
  await Sharing.shareAsync(dest);
  return dest;
}

/** Replaces the live database with the chosen backup. The app must be restarted afterwards. */
export async function restoreDatabase(db: SQLiteDatabase) {
  const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  if (res.canceled) return false;
  await db.closeAsync();
  await FileSystem.deleteAsync(`${dbPath()}-wal`, { idempotent: true });
  await FileSystem.deleteAsync(`${dbPath()}-shm`, { idempotent: true });
  await FileSystem.copyAsync({ from: res.assets[0].uri, to: dbPath() }).catch(async () => {
    await FileSystem.deleteAsync(dbPath(), { idempotent: true });
    await FileSystem.copyAsync({ from: res.assets[0].uri, to: dbPath() });
  });
  return true;
}
