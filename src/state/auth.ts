import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Role } from '../core/rbac';

const hashPin = (pin: string, salt: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);

export async function createUser(db: SQLiteDatabase, name: string, role: Role, pin: string) {
  if (!name.trim()) throw new Error('Name required');
  if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN must be 4–8 digits');
  const salt = Crypto.randomUUID();
  await db.runAsync('INSERT INTO users(name,role,pin_hash,pin_salt) VALUES(?,?,?,?)', name.trim(), role, await hashPin(pin, salt), salt);
}

export async function verifyPin(db: SQLiteDatabase, userId: number, pin: string) {
  const u = await db.getFirstAsync<{ id: number; name: string; role: Role; pin_hash: string; pin_salt: string }>(
    'SELECT * FROM users WHERE id=? AND active=1', userId);
  if (!u) throw new Error('User not found');
  if ((await hashPin(pin, u.pin_salt)) !== u.pin_hash) throw new Error('Wrong PIN');
  return { id: u.id, name: u.name, role: u.role };
}
