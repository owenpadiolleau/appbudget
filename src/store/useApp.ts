import { create } from 'zustand';
import { demoData } from '../data/demo';
import { withIncomeShift, type Transaction } from '../lib/finance';
import { addTransaction, removeTransaction, updateTransaction } from './actions';
import {
  addProfile as addProfileTo,
  defaultIndex,
  removeProfile as removeProfileFrom,
  renameProfile as renameProfileIn,
  setupProfiles as setupProfilesIn,
  updateProfile as updateProfileIn,
  switchProfile as switchProfileIn,
  type ProfileIndex,
} from './profiles';
import { indexedDbRepository } from './repository';
import { emptyData, type AppData } from './types';

const repo = indexedDbRepository();

interface AppState {
  /** `undefined` tant que le chargement n'est pas fini, `null` au premier lancement du profil. */
  data: AppData | null | undefined;
  /** Profils de l'appareil et profil actif. */
  profiles: ProfileIndex;
  hydrate: () => Promise<void>;
  start: (mode: 'demo' | 'empty', checkingBalance?: number) => void;
  add: (tx: Transaction) => void;
  remove: (id: string) => void;
  update: (id: string, tx: Transaction) => void;
  /** Applique une transformation pure (voir store/actions.ts) et sauvegarde. */
  apply: (fn: (d: AppData) => AppData) => void;
  /** Efface les données du profil actif. */
  reset: () => Promise<void>;
  switchProfile: (id: string) => Promise<void>;
  addProfile: (name: string, emoji?: string) => Promise<void>;
  renameProfile: (id: string, name: string) => void;
  /** Change le prénom et/ou l'avatar d'un profil. */
  editProfile: (id: string, patch: { name?: string; emoji?: string }) => void;
  /** Parcours de départ : crée tous les profils d'un coup, puis ouvre `activeIndex`. */
  setupProfiles: (people: { name: string; emoji?: string }[], activeIndex: number) => Promise<void>;
  /** Supprime un profil et toutes ses données. */
  deleteProfile: (id: string) => Promise<void>;
}

export const useApp = create<AppState>((setState, getState) => {
  const persist = (data: AppData) => {
    repo.save(getState().profiles.activeId, data).catch((e: unknown) => console.error('Sauvegarde impossible', e));
  };
  const saveIndex = (index: ProfileIndex) => {
    setState({ profiles: index });
    repo.saveIndex(index).catch((e: unknown) => console.error('Sauvegarde impossible', e));
  };
  const loadActive = async () => {
    try {
      setState({ data: await repo.load(getState().profiles.activeId) });
    } catch (e) {
      console.error('Lecture impossible', e);
      setState({ data: null });
    }
  };
  const update = (fn: (d: AppData) => AppData) => {
    const current = getState().data;
    if (!current) return;
    const next = fn(current);
    setState({ data: next });
    persist(next);
  };

  return {
    data: undefined,
    profiles: defaultIndex(),
    hydrate: async () => {
      // Demande au navigateur de ne pas effacer nos données en cas de manque de place.
      void navigator.storage?.persist?.();
      try {
        setState({ profiles: await repo.loadIndex() });
      } catch (e) {
        console.error('Lecture des profils impossible', e);
      }
      await loadActive();
    },
    start: (mode, checkingBalance = 0) => {
      const data: AppData = mode === 'demo' ? { version: 1, mode: 'demo', ...demoData() } : emptyData(checkingBalance);
      setState({ data });
      persist(data);
    },
    add: (tx) => update((d) => addTransaction(d, withIncomeShift(tx, d.incomeShift))),
    remove: (id) => update((d) => removeTransaction(d, id)),
    update: (id, tx) => update((d) => updateTransaction(d, id, withIncomeShift(tx, d.incomeShift))),
    apply: update,
    reset: async () => {
      await repo.clear(getState().profiles.activeId);
      setState({ data: null });
    },
    switchProfile: async (id) => {
      saveIndex(switchProfileIn(getState().profiles, id));
      setState({ data: undefined });
      await loadActive();
    },
    addProfile: async (name, emoji) => {
      saveIndex(addProfileTo(getState().profiles, name, crypto.randomUUID(), emoji));
      setState({ data: undefined });
      await loadActive();
    },
    renameProfile: (id, name) => saveIndex(renameProfileIn(getState().profiles, id, name)),
    editProfile: (id, patch) => saveIndex(updateProfileIn(getState().profiles, id, patch)),
    setupProfiles: async (people, activeIndex) => {
      const index = setupProfilesIn(people, () => crypto.randomUUID());
      saveIndex(switchProfileIn(index, index.profiles[activeIndex]?.id ?? index.activeId));
      setState({ data: undefined });
      await loadActive();
    },
    deleteProfile: async (id) => {
      const before = getState().profiles;
      const next = removeProfileFrom(before, id);
      if (next === before) return;
      await repo.clear(id);
      saveIndex(next);
      if (before.activeId === id) {
        setState({ data: undefined });
        await loadActive();
      }
    },
  };
});
