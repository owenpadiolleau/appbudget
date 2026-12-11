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
  setProfileLock as setProfileLockIn,
  updateProfile as updateProfileIn,
  switchProfile as switchProfileIn,
  type ProfileIndex,
  type ProfileLook,
  PROFILE_EMOJIS,
} from './profiles';
import type { BackupContent } from './backup';
import type { ProfileLock } from '../lib/lock';
import { indexedDbRepository } from './repository';
import { emptyData, type AppData } from './types';

const repo = indexedDbRepository();
const PICKED_KEY = 'profile-picked';
const UNLOCKED_KEY = 'profiles-unlocked';
const readUnlocked = (): string[] => {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(UNLOCKED_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const writeUnlocked = (ids: string[]) => {
  try {
    sessionStorage.setItem(UNLOCKED_KEY, JSON.stringify(ids));
  } catch {
    // navigation privée
  }
};
const readPicked = () => {
  try {
    return sessionStorage.getItem(PICKED_KEY) === '1';
  } catch {
    return false;
  }
};

interface AppState {
  /** `undefined` tant que le chargement n'est pas fini, `null` au premier lancement du profil. */
  data: AppData | null | undefined;
  /** Profils de l'appareil et profil actif. */
  profiles: ProfileIndex;
  /** Profil choisi depuis l'ouverture de l'app (écran « Qui est là ? » sinon, s'il y a plusieurs profils). */
  picked: boolean;
  /** Profils déverrouillés depuis l'ouverture de l'app (code ou biométrie). */
  unlocked: string[];
  unlock: (id: string) => void;
  /** Reverrouille tout (app laissée en arrière-plan). */
  relock: () => void;
  setLock: (id: string, lock: ProfileLock | undefined) => void;
  /** Revient à l'écran « Qui est là ? ». */
  unpick: () => void;
  /** Ouvre le profil choisi sur l'écran « Qui est là ? ». */
  pickProfile: (id: string) => Promise<void>;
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
  addProfile: (name: string, look?: ProfileLook) => Promise<void>;
  renameProfile: (id: string, name: string) => void;
  /** Change le prénom et/ou l'avatar d'un profil. */
  editProfile: (id: string, patch: { name?: string } & ProfileLook) => void;
  /** Parcours de départ : crée tous les profils d'un coup, puis ouvre `activeIndex`. */
  setupProfiles: (people: ({ name: string } & ProfileLook)[], activeIndex: number) => Promise<void>;
  /** Supprime un profil et toutes ses données. */
  deleteProfile: (id: string) => Promise<void>;
  /** Restaure une sauvegarde : au premier lancement (remplace le profil de départ) ou comme nouveau profil. */
  restoreBackup: (content: BackupContent, asNewProfile: boolean) => Promise<void>;
  /** Efface tous les profils et leurs données : retour à l'écran de bienvenue. */
  resetAll: () => Promise<void>;
}

export const useApp = create<AppState>((setState, getState) => {
  const persist = (data: AppData) => {
    repo.save(getState().profiles.activeId, data).catch((e: unknown) => console.error('Sauvegarde impossible', e));
  };
  const saveIndex = (index: ProfileIndex) => {
    setState({ profiles: index });
    repo.saveIndex(index).catch((e: unknown) => console.error('Sauvegarde impossible', e));
  };
  const markPicked = () => {
    setState({ picked: true });
    try {
      sessionStorage.setItem(PICKED_KEY, '1');
    } catch {
      // navigation privée : tant pis, l'écran reviendra
    }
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
    if (next === current) return;
    setState({ data: next });
    persist(next);
  };

  return {
    data: undefined,
    profiles: defaultIndex(),
    picked: readPicked(),
    unlocked: readUnlocked(),
    unpick: () => {
      setState({ picked: false });
      try {
        sessionStorage.removeItem(PICKED_KEY);
      } catch {
        // navigation privée
      }
    },
    unlock: (id) => {
      const next = [...new Set([...getState().unlocked, id])];
      setState({ unlocked: next });
      writeUnlocked(next);
    },
    relock: () => {
      setState({ unlocked: [] });
      writeUnlocked([]);
    },
    setLock: (id, lock) => {
      saveIndex(setProfileLockIn(getState().profiles, id, lock));
      // Celui qui vient de poser son code est déjà devant l'app.
      if (lock) getState().unlock(id);
    },
    pickProfile: async (id) => {
      if (id !== getState().profiles.activeId) await getState().switchProfile(id);
      else markPicked();
    },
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
      markPicked();
      saveIndex(switchProfileIn(getState().profiles, id));
      setState({ data: undefined });
      await loadActive();
    },
    addProfile: async (name, look) => {
      markPicked();
      saveIndex(addProfileTo(getState().profiles, name, crypto.randomUUID(), look));
      setState({ data: undefined });
      await loadActive();
    },
    renameProfile: (id, name) => saveIndex(renameProfileIn(getState().profiles, id, name)),
    editProfile: (id, patch) => saveIndex(updateProfileIn(getState().profiles, id, patch)),
    setupProfiles: async (people, activeIndex) => {
      markPicked();
      const index = setupProfilesIn(people, () => crypto.randomUUID());
      saveIndex(switchProfileIn(index, index.profiles[activeIndex]?.id ?? index.activeId));
      setState({ data: undefined });
      await loadActive();
    },
    restoreBackup: async ({ data, profile }, asNewProfile) => {
      markPicked();
      const look = { emoji: profile?.emoji ?? PROFILE_EMOJIS[0], ...(profile?.photo ? { photo: profile.photo } : {}) };
      const name = profile?.name ?? 'Moi';
      const index = asNewProfile
        ? addProfileTo(getState().profiles, name, crypto.randomUUID(), look)
        : setupProfilesIn([{ name, ...look }], () => crypto.randomUUID());
      saveIndex(index);
      setState({ data });
      persist(data);
    },
    resetAll: async () => {
      await Promise.all(getState().profiles.profiles.map((p) => repo.clear(p.id)));
      saveIndex(defaultIndex());
      setState({ data: null });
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
