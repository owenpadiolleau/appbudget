import { useCallback, useEffect, useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { SideNav } from './components/SideNav';
import { Toast, type ToastState } from './components/ui/Toast';
import { AccueilScreen } from './features/accueil/AccueilScreen';
import { BudgetScreen } from './features/budget/BudgetScreen';
import { TxDetailSheet } from './features/budget/TxDetailSheet';
import { CompteScreen } from './features/compte/CompteScreen';
import { AnalyseScreen } from './features/analyse/AnalyseScreen';
import { ImportSheet } from './features/import/ImportSheet';
import { Welcome } from './features/onboarding/Welcome';
import { ProfileGate } from './features/onboarding/ProfileGate';
import { activeProfile, isFreshIndex } from './store/profiles';
import { LockScreen } from './features/onboarding/LockScreen';
import { ProfileSheet } from './features/profils/ProfileSheet';
import { AccountDetailSheet } from './features/patrimoine/AccountDetailSheet';
import { AccountFormSheet } from './features/patrimoine/AccountFormSheet';
import { CheckingSheet } from './features/patrimoine/CheckingSheet';
import { PatrimoineScreen } from './features/patrimoine/PatrimoineScreen';
import { QuickEntrySheet } from './features/saisie/QuickEntrySheet';
import { AddMenuSheet } from './features/ajout/AddMenuSheet';
import { fetchCryptoPrices } from './lib/prices';
import { refreshHistory, refreshQuotes } from './lib/stockQuotes';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { checkingBalance, currentMonth, liveCoinIds, liveTickers, syncLines, withLivePrices, withTickerPrices, type Transaction, type TxType } from './lib/finance';
import { addAccount, findStored, removeAccount, replaceAccount, setCheckingBalance } from './store/actions';
import { useApp } from './store/useApp';

const SAVED_LABEL = {
  expense: 'Dépense ajoutée',
  income: 'Revenu ajouté',
  saving: 'Épargne ajoutée',
  withdrawal: 'Retrait ajouté',
} as const;

/** Feuille ouverte : saisie, détail d'une opération (instance affichée) ou modification (opération stockée). */
type Panel =
  | { kind: 'menu' }
  | { kind: 'add'; mode?: TxType }
  | { kind: 'detail'; tx: Transaction }
  | { kind: 'edit'; tx: Transaction }
  | { kind: 'account'; id: string }
  | { kind: 'accountForm'; id?: string }
  | { kind: 'checking' }
  | { kind: 'import'; accountId?: string; file?: File }
  | { kind: 'profiles' }
  | null;

export function App() {
  const data = useApp((s) => s.data);
  const profiles = useApp((s) => s.profiles);
  const picked = useApp((s) => s.picked);
  const unlocked = useApp((s) => s.unlocked);
  const relock = useApp((s) => s.relock);
  const hydrate = useApp((s) => s.hydrate);
  const add = useApp((s) => s.add);
  const remove = useApp((s) => s.remove);
  const update = useApp((s) => s.update);
  const apply = useApp((s) => s.apply);
  const activeProfileId = useApp((s) => s.profiles.activeId);
  const [tab, setTab] = useState<Tab>('accueil');
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  /** Mois à ouvrir dans Budget (après un import de relevé). */
  const [budgetMonth, setBudgetMonth] = useState<string | undefined>();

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
    // Le mois choisi par l'import ne sert qu'une fois.
    if (tab !== 'budget') setBudgetMonth(undefined);
  }, [tab]);

  // Comme une appli bancaire : après plus d'une minute hors de l'app, on redemande le code.
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) relock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [relock]);

  // Cours des cryptos en direct : à l'ouverture, puis toutes les 5 minutes tant que l'app est affichée.
  const coinKey = data ? liveCoinIds(data.accounts).join(',') : '';
  useEffect(() => {
    if (!coinKey) return;
    const ctrl = new AbortController();
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      fetchCryptoPrices(coinKey.split(','), ctrl.signal)
        .then((prices) => {
          const at = new Date().toISOString();
          apply((d) => ({ ...d, accounts: withLivePrices(d.accounts, prices, at) }));
        })
        .catch(() => undefined); // Hors ligne : on garde le dernier cours connu.
    };
    refresh();
    const id = setInterval(refresh, 5 * 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      ctrl.abort();
      clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [coinKey, apply]);

  // Cours des actions et ETF (clé gratuite de l'utilisateur) : au plus toutes les 2 h, dans la limite du quota du jour.
  const tickerKey = data ? liveTickers(data.accounts).join(',') : '';
  useEffect(() => {
    if (!tickerKey) return;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      refreshQuotes(tickerKey.split(','))
        .then((r) => {
          if (!('prices' in r)) return;
          const at = new Date().toISOString();
          apply((d) => ({ ...d, accounts: withTickerPrices(d.accounts, r.prices, at) }));
        })
        .catch(() => undefined);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [tickerKey, apply]);

  // Lignes reliées aux relevés : parts estimées au cours de chaque jour d'achat et prix moyen (historique : 1 appel/titre/jour).
  const linesKey = data
    ? data.accounts
        .filter((a) => a.holdings?.length && a.history?.length)
        .map((a) => `${a.id}:${a.history?.length}:${(a.holdings ?? []).map((h) => `${h.ticker ?? ''}/${h.opLabel ?? h.name}/${h.manualQuantity ? 1 : 0}`).join(',')}`)
        .join('|')
    : '';
  const lineSymbols = data
    ? [...new Set(data.accounts.filter((a) => a.history?.length).flatMap((a) => (a.holdings ?? []).map((h) => h.ticker?.toUpperCase() ?? '')))]
        .filter(Boolean)
        .join(',')
    : '';
  useEffect(() => {
    if (!linesKey) return;
    let alive = true;
    refreshHistory(lineSymbols ? lineSymbols.split(',') : [])
      .then((closes) => {
        if (!alive) return;
        apply((d) => {
          const accounts = d.accounts.map((a) => syncLines(a, closes));
          return accounts.every((a, i) => a === d.accounts[i]) ? d : { ...d, accounts };
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [linesKey, lineSymbols, apply]);

  // Sur ordi : un relevé glissé n'importe où dans l'app ouvre l'import.
  const ready = Boolean(data);
  useEffect(() => {
    if (!ready) return;
    const hasFile = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const onOver = (e: DragEvent) => {
      if (hasFile(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFile(e) || e.defaultPrevented) return;
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file) setPanel({ kind: 'import', file });
    };
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [ready]);

  const close = useCallback(() => setPanel(null), []);
  const openAdd = useCallback(() => setPanel({ kind: 'add' }), []);
  const openTx = useCallback((tx: Transaction) => setPanel({ kind: 'detail', tx }), []);

  const onSaved = useCallback(
    (tx: Transaction, previous?: Transaction) => {
      setPanel(null);
      if (previous) setToast({ text: 'Opération modifiée', onUndo: () => update(previous.id, previous) });
      else setToast({ text: SAVED_LABEL[tx.type], onUndo: () => remove(tx.id) });
    },
    [remove, update],
  );

  if (data === undefined) return null; // chargement (quelques millisecondes)
  // Premier lancement (ou remise à zéro) : création des profils, même si des données existent déjà.
  if (isFreshIndex(profiles)) return <Welcome onImport={() => setPanel({ kind: 'import' })} />;
  // Ouverture de l'app : qui est là ? puis code / Face ID si le profil est verrouillé.
  if (profiles.profiles.length > 1 && !picked) return <ProfileGate />;
  if (activeProfile(profiles).lock && !unlocked.includes(profiles.activeId)) return <LockScreen />;
  if (data === null) return <Welcome onImport={() => setPanel({ kind: 'import' })} />;

  const accountOf = (id: string) => data.accounts.find((a) => a.id === id);

  const deleteTx = (shown: Transaction) => {
    const stored = findStored(data, shown.id);
    if (!stored) return;
    remove(stored.id);
    setPanel(null);
    setToast({ text: 'Opération supprimée', onUndo: () => add(stored) });
  };

  return (
    <div
      className="mx-auto min-h-full max-w-md px-4 pb-32 md:max-w-xl lg:max-w-none lg:pr-10 lg:pb-12 lg:pl-[288px]"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}
    >
      <SideNav tab={tab} onTab={setTab} onAdd={() => setPanel({ kind: 'menu' })} onProfiles={() => setPanel({ kind: 'profiles' })} />
      <main key={`${activeProfileId}-${tab}`} className="lg:mx-auto lg:max-w-5xl lg:pt-4">
        {tab === 'accueil' && <AccueilScreen
            data={data}
            onNavigate={setTab}
            onAdd={openAdd}
            onImport={() => setPanel({ kind: 'import' })}
            onOpenTx={openTx}
            onProfiles={() => setPanel({ kind: 'profiles' })}
            onOpenBudget={(m) => {
              setBudgetMonth(m);
              setTab('budget');
            }}
          />}
        {tab === 'budget' && <BudgetScreen data={data} onOpenTx={openTx} onAdd={openAdd} initialMonth={budgetMonth} />}
        {tab === 'patrimoine' && (
          <PatrimoineScreen
            data={data}
            onOpenAccount={(a) => setPanel({ kind: 'account', id: a.id })}
            onAddAccount={() => setPanel({ kind: 'accountForm' })}
            onChecking={() => setPanel({ kind: 'checking' })}
            onImport={() => setPanel({ kind: 'import' })}
          />
        )}
        {tab === 'analyse' && <AnalyseScreen data={data} onPatrimoine={() => setTab('patrimoine')} onImport={() => setPanel({ kind: 'import' })} />}
        {tab === 'compte' && <CompteScreen onImport={() => setPanel({ kind: 'import' })} onProfiles={() => setPanel({ kind: 'profiles' })} />}
      </main>

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}

      <BottomNav tab={tab} onTab={setTab} onAdd={() => setPanel({ kind: 'menu' })} />

      {panel?.kind === 'menu' && (
        <AddMenuSheet
          onClose={close}
          onEntry={(mode) => setPanel({ kind: 'add', mode })}
          onFile={(file) => setPanel({ kind: 'import', file })}
        />
      )}
      {panel?.kind === 'add' && <QuickEntrySheet initialMode={panel.mode} onClose={close} onSaved={onSaved} />}
      {panel?.kind === 'edit' && <QuickEntrySheet key={panel.tx.id} editing={panel.tx} onClose={close} onSaved={onSaved} />}
      {panel?.kind === 'detail' && (
        <TxDetailSheet
          tx={panel.tx}
          targetName={data.accounts.find((a) => a.id === panel.tx.targetAccountId)?.name}
          onClose={close}
          onDelete={() => deleteTx(panel.tx)}
          onEdit={() => {
            const stored = findStored(data, panel.tx.id);
            if (stored) setPanel({ kind: 'edit', tx: stored });
          }}
        />
      )}
      {panel?.kind === 'account' && accountOf(panel.id) && (
        <AccountDetailSheet
          account={accountOf(panel.id)!}
          onClose={close}
          onEdit={() => setPanel({ kind: 'accountForm', id: panel.id })}
          onImport={() => setPanel({ kind: 'import', accountId: panel.id })}
          onToast={(text) => setToast({ text })}
        />
      )}
      {panel?.kind === 'accountForm' && (
        <AccountFormSheet
          account={panel.id ? accountOf(panel.id) : undefined}
          onClose={close}
          onSave={(a) => {
            if (panel.id) apply((d) => replaceAccount(d, a));
            else apply((d) => addAccount(d, a));
            setPanel({ kind: 'account', id: a.id });
            setToast({ text: panel.id ? 'Compte modifié' : 'Compte créé' });
          }}
          onDelete={
            panel.id
              ? () => {
                  const id = panel.id!;
                  const name = accountOf(id)?.name ?? 'Compte';
                  apply((d) => removeAccount(d, id));
                  setPanel(null);
                  setToast({ text: `${name} supprimé` });
                }
              : undefined
          }
        />
      )}
      {panel?.kind === 'profiles' && <ProfileSheet onClose={close} />}
      {panel?.kind === 'import' && (
        <ImportSheet
          data={data}
          accountId={panel.accountId}
          initialFile={panel.file}
          onClose={close}
          onDone={(fn, message, month) => {
            const before = data;
            apply(fn);
            setPanel(null);
            if (month) {
              setBudgetMonth(month);
              setTab('budget');
            }
            setToast({ text: message, onUndo: () => apply(() => before) });
          }}
          onApply={(fn, message) => {
            const before = data;
            apply(fn);
            setToast({ text: message, onUndo: () => apply(() => before) });
          }}
        />
      )}
      {panel?.kind === 'checking' && (
        <CheckingSheet
          balance={checkingBalance(data.checkingStartBalance, data.transactions, currentMonth())}
          onClose={close}
          onSave={(v) => {
            apply((d) => setCheckingBalance(d, v, currentMonth()));
            setPanel(null);
            setToast({ text: 'Compte courant recalé' });
          }}
        />
      )}
    </div>
  );
}
