import { create } from 'zustand';
import type { Role } from '../core/rbac';

export const useData = create<{ version: number; bump: () => void }>(set => ({
  version: 0, bump: () => set(s => ({ version: s.version + 1 })),
}));

export interface SessionUser { id: number; name: string; role: Role }
export const useAuth = create<{ user: SessionUser | null; login: (u: SessionUser) => void; logout: () => void }>(set => ({
  user: null, login: user => set({ user }), logout: () => set({ user: null }),
}));
