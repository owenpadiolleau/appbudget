import { createStore, del, get, set } from 'idb-keyval';
import type { AppData } from './types';

/**
 * Couche d'accès aux données. Aujourd'hui : IndexedDB sur l'appareil.
 * Demain : on pourra brancher un backend (ex. Supabase) sans toucher à l'interface.
 */
export interface Repository {
  load(): Promise<AppData | null>;
  save(data: AppData): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'app-data';

export function indexedDbRepository(): Repository {
  const store = createStore('budget', 'data');
  return {
    load: async () => (await get<AppData>(KEY, store)) ?? null,
    save: (data) => set(KEY, data, store),
    clear: () => del(KEY, store),
  };
}
