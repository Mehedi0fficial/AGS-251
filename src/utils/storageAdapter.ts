import type { HubState, StorageSyncAdapter } from '../types';
import { parseBackupJson } from './hubLogic';

export const HUB_STORAGE_KEY = 'diu_course_hub_state_v1';

/**
 * Local-first storage adapter.
 * To connect Supabase or Firebase later, implement the same load/save/clear
 * interface and sync mutations inside the adapter without rewriting views.
 */
export function createLocalStorageAdapter(key = HUB_STORAGE_KEY): StorageSyncAdapter {
  return {
    key,
    load: (): HubState | null => {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        const raw = window.localStorage.getItem(key);
        if (!raw) return null;
        return parseBackupJson(raw);
      } catch {
        return null;
      }
    },
    save: (state: HubState): void => {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // Ignore quota errors cleanly; state remains usable in memory.
      }
    },
    clear: (): void => {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors cleanly.
      }
    },
  };
}
