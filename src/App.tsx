import { useEffect, useMemo, useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { demoData } from './data/demo';
import { AccueilScreen } from './features/accueil/AccueilScreen';
import { Soon } from './features/Soon';

export function App() {
  const [tab, setTab] = useState<Tab>('accueil');
  const [toast, setToast] = useState<string | null>(null);
  // Étape 1 : données de démo en lecture seule. Le stockage local arrive à l'étape 2.
  const data = useMemo(() => demoData(), []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => window.scrollTo({ top: 0 }), [tab]);

  return (
    <div className="mx-auto min-h-full max-w-md px-4 pb-32" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <main key={tab}>
        {tab === 'accueil' && <AccueilScreen {...data} onNavigate={setTab} />}
        {tab === 'budget' && <Soon title="Budget" step="l'étape 3" />}
        {tab === 'patrimoine' && <Soon title="Patrimoine" step="l'étape 4" />}
        {tab === 'compte' && <Soon title="Compte" step="l'étape 4" />}
      </main>

      {toast && (
        <div role="status" className="rise fixed inset-x-0 bottom-28 z-30 mx-auto w-fit rounded-full bg-hero px-4 py-2.5 text-[13px] font-semibold text-hero-ink shadow-float">
          {toast}
        </div>
      )}

      <BottomNav tab={tab} onTab={setTab} onAdd={() => setToast('La saisie rapide arrive à l’étape 2')} />
    </div>
  );
}
