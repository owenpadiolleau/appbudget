import { createStore, del, get, set } from 'idb-keyval';
import { dataKey, defaultIndex, type ProfileIndex } from './profiles';
import type { AppData } from './types';

/**
 * Couche d'accès aux données. Aujourd'hui : IndexedDB sur l'appareil, une entrée par profil.
 * Demain : on pourra brancher un backend (ex. Supabase) sans toucher à l'interface.
 */
export interface Repository {
  loadIndex(): Promise<ProfileIndex>;
  saveIndex(index: ProfileIndex): Promise<void>;
  load(profileId: string): Promise<AppData | null>;
  save(profileId: string, data: AppData): Promise<void>;
  clear(profileId: string): Promise<void>;
}

const INDEX_KEY = 'profiles';

export function indexedDbRepository(): Repository {
  const store = createStore('budget', 'data');
  return {
    loadIndex: async () => (await get<ProfileIndex>(INDEX_KEY, store)) ?? defaultIndex(),
    saveIndex: (index) => set(INDEX_KEY, index, store),
    load: async (id) => (await get<AppData>(dataKey(id), store)) ?? null,
    save: (id, data) => set(dataKey(id), data, store),
    clear: (id) => del(dataKey(id), store),
  };
}
