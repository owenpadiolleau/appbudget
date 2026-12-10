import { useCallback, useEffect, useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { Toast, type ToastState } from './components/ui/Toast';
import { AccueilScreen } from './features/accueil/AccueilScreen';
import { CompteScreen } from './features/compte/CompteScreen';
import { Welcome } from './features/onboarding/Welcome';
import { QuickEntrySheet } from './features/saisie/QuickEntrySheet';
import { Soon } from './features/Soon';
import { applyTheme, watchSystemTheme } from './lib/theme';
import type { Transaction } from './lib/finance';
import { useApp } from './store/useApp';

const SAVED_LABEL = { expense: 'Dépense ajoutée', income: 'Revenu ajouté', saving: 'Épargne ajoutée' } as const;

export function App() {
  const data = useApp((s) => s.data);
  const hydrate = useApp((s) => s.hydrate);
  const remove = useApp((s) => s.remove);
  const [tab, setTab] = useState<Tab>('accueil');
  const [entryOpen, setEntryOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    applyTheme();
    watchSystemTheme();
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);

  const closeEntry = useCallback(() => setEntryOpen(false), []);
  const onSaved = useCallback(
    (tx: Transaction) => {
      setEntryOpen(false);
      setToast({ text: SAVED_LABEL[tx.type], onUndo: () => remove(tx.id) });
    },
    [remove],
  );

  if (data === undefined) return null; // chargement (quelques millisecondes)
  if (data === null) return <Welcome />;

  return (
    <div className="mx-auto min-h-full max-w-md px-4 pb-32" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <main key={tab}>
        {tab === 'accueil' && <AccueilScreen data={data} onNavigate={setTab} onAdd={() => setEntryOpen(true)} />}
        {tab === 'budget' && <Soon title="Budget" step="l'étape 3" />}
        {tab === 'patrimoine' && <Soon title="Patrimoine" step="l'étape 4" />}
        {tab === 'compte' && <CompteScreen />}
      </main>

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}

      <BottomNav tab={tab} onTab={setTab} onAdd={() => setEntryOpen(true)} />
      {entryOpen && <QuickEntrySheet onClose={closeEntry} onSaved={onSaved} />}
    </div>
  );
}
