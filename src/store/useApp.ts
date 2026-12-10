import { create } from 'zustand';
import { demoData } from '../data/demo';
import type { Transaction } from '../lib/finance';
import { addTransaction, removeTransaction, updateTransaction } from './actions';
import { indexedDbRepository } from './repository';
import { emptyData, type AppData } from './types';

const repo = indexedDbRepository();

interface AppState {
  /** `undefined` tant que le chargement n'est pas fini, `null` au premier lancement. */
  data: AppData | null | undefined;
  hydrate: () => Promise<void>;
  start: (mode: 'demo' | 'empty', checkingBalance?: number) => void;
  add: (tx: Transaction) => void;
  remove: (id: string) => void;
  update: (id: string, tx: Transaction) => void;
  /** Applique une transformation pure (voir store/actions.ts) et sauvegarde. */
  apply: (fn: (d: AppData) => AppData) => void;
  reset: () => Promise<void>;
}

const persist = (data: AppData) => {
  repo.save(data).catch((e: unknown) => console.error('Sauvegarde impossible', e));
};

export const useApp = create<AppState>((setState, getState) => {
  const update = (fn: (d: AppData) => AppData) => {
    const current = getState().data;
    if (!current) return;
    const next = fn(current);
    setState({ data: next });
    persist(next);
  };

  return {
    data: undefined,
    hydrate: async () => {
      // Demande au navigateur de ne pas effacer nos données en cas de manque de place.
      void navigator.storage?.persist?.();
      try {
        setState({ data: await repo.load() });
      } catch (e) {
        console.error('Lecture impossible', e);
        setState({ data: null });
      }
    },
    start: (mode, checkingBalance = 0) => {
      const data: AppData = mode === 'demo' ? { version: 1, mode: 'demo', ...demoData() } : emptyData(checkingBalance);
      setState({ data });
      persist(data);
    },
    add: (tx) => update((d) => addTransaction(d, tx)),
    remove: (id) => update((d) => removeTransaction(d, id)),
    update: (id, tx) => update((d) => updateTransaction(d, id, tx)),
    apply: update,
    reset: async () => {
      await repo.clear();
      setState({ data: null });
    },
  };
});
