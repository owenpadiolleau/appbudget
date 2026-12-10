import { Pencil, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Field } from '../../components/ui/Field';
import { Sheet } from '../../components/ui/Sheet';
import { accountIcon } from '../../data/accountIcons';
import { CountUp } from '../../components/ui/CountUp';
import { Segmented } from '../../components/ui/Segmented';
import {
  ASSET_LABEL,
  accountGain,
  accountGainPct,
  accountValue,
  assetKind,
  guessCoinId,
  holdingGain,
  holdingGainPct,
  holdingValue,
  isPortfolio,
  liveTickers,
  withTickerPrices,
  portfolioSummary,
  type Account,
  type AssetKind,
  type Holding,
} from '../../lib/finance';
import { searchCoin } from '../../lib/prices';
import { getQuotesKey, quotesLeft, refreshQuotes, searchSecurities, type Security } from '../../lib/stockQuotes';
import { formatEUR, formatEURRound, formatPct, formatSigned } from '../../lib/format';
import { parseAmount } from '../../lib/parse';
import { sellHoldingIn, updateAccount, upsertHolding } from '../../store/actions';
import { useApp } from '../../store/useApp';
import { AccountActivity } from './AccountActivity';
import { GoalBar } from './GoalBar';

interface Props {
  account: Account;
  onClose: () => void;
  onEdit: () => void;
  onToast: (text: string) => void;
  onImport: () => void;
}

type Mode =
  | { kind: 'view' }
  | { kind: 'value' }
  | { kind: 'cash' }
  | { kind: 'deposited' }
  | { kind: 'holding'; holding?: Holding; prefill?: { name: string; invested: number } }
  | { kind: 'price'; holding: Holding }
  | { kind: 'sell'; holding: Holding };

const gainColor = (n: number) => (n >= 0 ? 'var(--income)' : 'var(--danger)');
const toText = (n: number) => String(n).replace('.', ',');
const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

/** « En direct · 23:05 » pour une crypto, « Cours différé · 15:40 » pour un titre suivi, sinon « Cours du 10 déc. ». */
function priceNote(h: Holding): string {
  if (h.coinId) return h.priceAt ? `En direct · ${timeFmt.format(new Date(h.priceAt))}` : 'En direct';
  if (h.ticker) {
    if (!h.priceAt) return `${h.ticker} · cours à venir`;
    return isToday(h.priceAt) ? `${h.ticker} · cours différé · ${timeFmt.format(new Date(h.priceAt))}` : `${h.ticker} · cours du ${dayFmt.format(new Date(h.priceAt))}`;
  }
  return h.priceAt ? `Cours du ${dayFmt.format(new Date(h.priceAt))}` : 'Cours saisi à la main';
}

const SKIPPED: Record<'no-key' | 'recent' | 'quota', string> = {
  'no-key': 'Ajoute ta clé dans Réglages, « Cours de la bourse ».',
  recent: 'Cours déjà à jour.',
  quota: 'Plus assez de cours gratuits aujourd’hui : réessaie demain.',
};

/** Détail d'un compte : valeur, objectif, et pour un compte-titres ses lignes. */
export function AccountDetailSheet({ account, onClose, onEdit, onToast, onImport }: Props) {
  const apply = useApp((s) => s.apply);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const Icon = accountIcon(account.icon);
  const value = accountValue(account);
  const portfolio = isPortfolio(account);
  const gain = accountGain(account);
  const gainPct = accountGainPct(account);
  const txs = useApp((st) => st.data?.transactions);
  const summary = portfolio ? portfolioSummary(account, txs ?? []) : null;
  const tickers = liveTickers([account]);
  const [refreshing, setRefreshing] = useState(false);
  const refreshNow = async () => {
    setRefreshing(true);
    try {
      const r = await refreshQuotes(tickers, true);
      if ('prices' in r) {
        const at = new Date().toISOString();
        apply((d) => ({ ...d, accounts: withTickerPrices(d.accounts, r.prices, at) }));
        const n = Object.keys(r.prices).length;
        onToast(n ? `${n} cours actualisé${n > 1 ? 's' : ''}` : 'Aucun cours reçu');
      } else onToast(SKIPPED[r.skipped]);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Cours indisponibles');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Sheet label={account.name} onClose={onClose}>
      <div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1 pb-1">
        <div className="flex items-center gap-3 pt-1">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface-2">
            <Icon size={22} aria-hidden="true" />
          </span>
          <h2 className="flex-1 truncate text-[18px] font-extrabold">{account.name}</h2>
          <button type="button" onClick={onEdit} aria-label="Modifier le compte" className="press flex size-11 items-center justify-center rounded-full bg-surface-2">
            <Pencil size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <span className="tabular text-[38px] leading-tight font-extrabold tracking-tight">
            <CountUp value={value} format={formatEUR} />
          </span>
          {summary?.gain != null ? (
            <span className="tabular text-[13px] font-bold" style={{ color: gainColor(summary.gain) }}>
              {formatSigned(summary.gain)} · {formatPct(summary.gainPct)} depuis tes versements
            </span>
          ) : (
            portfolio &&
            (account.holdings?.length ?? 0) > 0 && (
              <span className="tabular text-[13px] font-bold" style={{ color: gainColor(gain) }}>
                {formatSigned(gain)} · {formatPct(gainPct)} de plus-value
              </span>
            )
          )}
        </div>

        {summary && (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setMode({ kind: 'deposited' })}
              aria-label="Total versé, modifier ce qui a été versé avant tes relevés"
              className="press rounded-2xl bg-surface-2 p-3 text-left"
            >
              <p className="text-[11px] font-bold text-muted">Versé</p>
              <p className="tabular text-[15px] font-extrabold">{summary.deposited === null ? '—' : formatEURRound(summary.deposited)}</p>
            </button>
            <div className="rounded-2xl bg-surface-2 p-3">
              <p className="text-[11px] font-bold text-muted">Placé</p>
              <p className="tabular text-[15px] font-extrabold">{formatEURRound(summary.holdingsValue + summary.untracked)}</p>
            </div>
            <div className="rounded-2xl bg-surface-2 p-3">
              <p className="text-[11px] font-bold text-muted">Liquidités</p>
              <p className="tabular text-[15px] font-extrabold">{formatEURRound(summary.cash)}</p>
            </div>
          </div>
        )}
        {summary && summary.untracked > 0 && mode.kind === 'view' && (
          <p className="rounded-2xl bg-surface-2 p-3 text-[12px] text-muted">
            {formatEUR(summary.untracked)} achetés d'après tes relevés sont comptés à leur prix d'achat. Touche « Suivre sa valeur » sur une
            ligne plus bas et donne son nombre de titres pour voir son vrai cours.
          </p>
        )}
        {mode.kind === 'deposited' && (
          <AmountForm
            label="Déjà versé avant tes relevés importés"
            initial={toText(account.depositedBefore ?? 0)}
            onCancel={() => setMode({ kind: 'view' })}
            onSubmit={(v) => {
              apply((d) => updateAccount(d, account.id, { depositedBefore: v }));
              setMode({ kind: 'view' });
              onToast('Total versé mis à jour');
            }}
          />
        )}

        {account.goal !== undefined && <GoalBar value={value} goal={account.goal} />}

        {mode.kind === 'view' && !portfolio && (
          <button
            type="button"
            onClick={() => setMode({ kind: 'value' })}
            className="press min-h-12 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink"
          >
            Mettre à jour le solde
          </button>
        )}

        {mode.kind === 'value' && (
          <AmountForm
            label="Nouveau solde"
            initial={toText(account.value ?? 0)}
            onCancel={() => setMode({ kind: 'view' })}
            onSubmit={(v) => {
              apply((d) => updateAccount(d, account.id, { value: v }));
              setMode({ kind: 'view' });
              onToast('Solde mis à jour');
            }}
          />
        )}

        {portfolio && (
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-extrabold">Lignes</h3>
              {tickers.length > 0 && (
                <button
                  type="button"
                  onClick={() => void refreshNow()}
                  disabled={refreshing}
                  className="press flex min-h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[12px] font-bold disabled:opacity-50"
                >
                  <RefreshCw size={14} aria-hidden="true" className={refreshing ? 'animate-spin' : undefined} />
                  {refreshing ? 'Actualisation…' : 'Actualiser les cours'}
                </button>
              )}
            </div>
            {(account.holdings ?? []).length === 0 && (
              <p className="rounded-2xl bg-surface-2 p-4 text-center text-[13px] text-muted">
                Ajoute tes actions, ETF ou cryptos pour suivre leur plus-value.
              </p>
            )}
            {(summary?.byKind ?? []).map((group) => (
              <div key={group.kind} className="flex flex-col gap-2">
                {(summary?.byKind.length ?? 0) > 1 && (
                  <p className="flex justify-between pt-1 text-[12px] font-bold text-muted">
                    <span>{ASSET_LABEL[group.kind]}</span>
                    <span className="tabular">{formatEUR(group.value)}</span>
                  </p>
                )}
            {group.holdings.map((h) => {
              const g = holdingGain(h);
              const editingThis = (mode.kind === 'price' || mode.kind === 'sell') && mode.holding.id === h.id;
              return (
                <div key={h.id} className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold">{h.name}</p>
                      <p className="tabular text-[12px] text-muted">
                        {toText(h.quantity)} × {formatEUR(h.costPrice)} (prix d’achat)
                      </p>
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                        {(h.coinId || h.ticker) && <span className="size-1.5 rounded-full bg-income" aria-hidden="true" />}
                        {priceNote(h)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tabular text-[14px] font-extrabold">{formatEUR(holdingValue(h))}</p>
                      <p className="tabular text-[12px] font-bold" style={{ color: gainColor(g) }}>
                        {formatSigned(g)} · {formatPct(holdingGainPct(h))}
                      </p>
                    </div>
                  </div>
                  {mode.kind === 'price' && editingThis ? (
                    <AmountForm
                      label={`Cours actuel de ${h.name}`}
                      initial={toText(h.price)}
                      onCancel={() => setMode({ kind: 'view' })}
                      onSubmit={(v) => {
                        apply((d) => upsertHolding(d, account.id, { ...h, price: v, priceAt: new Date().toISOString() }));
                        setMode({ kind: 'view' });
                      }}
                    />
                  ) : mode.kind === 'sell' && editingThis ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-[12px] text-muted">
                        La ligne disparaît et {formatEUR(holdingValue(h))} rejoignent les liquidités du compte.
                      </p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setMode({ kind: 'view' })} className="press min-h-10 flex-1 rounded-xl bg-surface text-[13px] font-bold">
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            apply((d) => sellHoldingIn(d, account.id, h.id));
                            setMode({ kind: 'view' });
                            onToast(`${h.name} vendu`);
                          }}
                          className="press min-h-10 flex-1 rounded-xl bg-danger text-[13px] font-bold text-danger-ink"
                        >
                          Vendre
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setMode({ kind: 'price', holding: h })} className="press min-h-10 flex-1 rounded-xl bg-surface text-[13px] font-bold">
                        Cours
                      </button>
                      <button type="button" onClick={() => setMode({ kind: 'holding', holding: h })} className="press min-h-10 flex-1 rounded-xl bg-surface text-[13px] font-bold">
                        Modifier
                      </button>
                      <button type="button" onClick={() => setMode({ kind: 'sell', holding: h })} className="press min-h-10 flex-1 rounded-xl bg-surface text-[13px] font-bold text-danger">
                        Vendre
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
              </div>
            ))}

            <div className="flex items-center justify-between rounded-2xl bg-surface-2 p-3.5">
              <div>
                <p className="text-[14px] font-bold">Liquidités</p>
                <p className="text-[12px] text-muted">Argent pas encore investi</p>
              </div>
              <button type="button" onClick={() => setMode({ kind: 'cash' })} className="press tabular min-h-10 rounded-xl bg-surface px-3 text-[14px] font-extrabold">
                {formatEUR(account.cash ?? 0)}
              </button>
            </div>
            {mode.kind === 'cash' && (
              <AmountForm
                label="Liquidités"
                initial={toText(account.cash ?? 0)}
                onCancel={() => setMode({ kind: 'view' })}
                onSubmit={(v) => {
                  apply((d) => updateAccount(d, account.id, { cash: v }));
                  setMode({ kind: 'view' });
                }}
              />
            )}

            {mode.kind === 'holding' ? (
              <HoldingForm
                holding={mode.holding}
                prefill={mode.prefill}
                onCancel={() => setMode({ kind: 'view' })}
                onSubmit={(h) => {
                  apply((d) => upsertHolding(d, account.id, h));
                  setMode({ kind: 'view' });
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setMode({ kind: 'holding' })}
                className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink"
              >
                <Plus size={18} aria-hidden="true" /> Ajouter une action, un ETF…
              </button>
            )}
          </section>
        )}

        {mode.kind === 'view' && (
          <AccountActivity
            account={account}
            onImport={onImport}
            onAddLine={(l) => setMode({ kind: 'holding', prefill: { name: l.name, invested: l.invested } })}
          />
        )}
      </div>
    </Sheet>
  );
}

function AmountForm({
  label,
  initial,
  onSubmit,
  onCancel,
}: {
  label: string;
  initial: string;
  onSubmit: (v: number) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState(initial);
  const parsed = parseAmount(v);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed !== null && parsed >= 0) onSubmit(parsed);
      }}
    >
      <Field label={label} value={v} onChange={setV} inputMode="decimal" suffix="€" autoFocus onFocus={(e) => e.target.select()} />
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="press min-h-11 flex-1 rounded-2xl bg-surface-2 text-[13px] font-bold">
          Annuler
        </button>
        <button type="submit" disabled={parsed === null || parsed < 0} className="press min-h-11 flex-1 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink disabled:opacity-40">
          Valider
        </button>
      </div>
    </form>
  );
}

function HoldingForm({
  holding,
  prefill,
  onSubmit,
  onCancel,
}: {
  holding?: Holding;
  /** Ligne créée depuis un achat lu dans un relevé : le prix d'achat se déduit de la quantité. */
  prefill?: { name: string; invested: number };
  onSubmit: (h: Holding) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(holding?.name ?? prefill?.name ?? '');
  const [qty, setQtyRaw] = useState(holding ? toText(holding.quantity) : '');
  const [cost, setCost] = useState(holding ? toText(holding.costPrice) : '');
  const setQty = (v: string) => {
    setQtyRaw(v);
    const n = parseAmount(v);
    if (prefill && n !== null && n > 0) setCost(toText(Math.round((prefill.invested / n) * 100) / 100));
  };
  const [price, setPrice] = useState(holding ? toText(holding.price) : '');
  const [kindChoice, setKind] = useState<AssetKind | null>(holding?.asset ?? null);
  const kind = kindChoice ?? assetKind({ name, coinId: holding?.coinId });
  const [busy, setBusy] = useState(false);
  const [ticker, setTicker] = useState(holding?.ticker ?? '');
  const q = parseAmount(qty);
  const c = parseAmount(cost);
  const p = price.trim() === '' ? c : parseAmount(price);
  const valid = name.trim() !== '' && q !== null && q > 0 && c !== null && c >= 0 && p !== null && p >= 0;

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-line p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || q === null || c === null || p === null) return;
        const base: Holding = { id: holding?.id ?? crypto.randomUUID(), name: name.trim(), quantity: q, costPrice: c, price: p, asset: kind };
        if (price.trim() !== '' && (!holding || p !== holding.price)) base.priceAt = new Date().toISOString();
        else if (holding?.priceAt) base.priceAt = holding.priceAt;
        if (kind === 'crypto') {
          // Cours en direct : identifiant connu, sinon recherche par nom (hors ligne, la ligne reste manuelle).
          let coinId = holding?.coinId ?? guessCoinId(name);
          if (!coinId) {
            setBusy(true);
            coinId = (await searchCoin(name).catch(() => undefined))?.id;
            setBusy(false);
          }
          if (coinId) base.coinId = coinId;
        } else if (ticker) base.ticker = ticker;
        onSubmit(base);
      }}
    >
      <p className="text-[15px] font-extrabold">{holding ? 'Modifier la ligne' : 'Nouvelle ligne'}</p>
      {prefill && (
        <p className="-mt-2 text-[12px] text-muted">
          {formatEUR(prefill.invested)} investis d'après tes relevés. Indique le nombre de titres : le prix d'achat se calcule tout seul.
        </p>
      )}
      <Field label="Nom" value={name} onChange={setName} placeholder="ETF MSCI World, Bitcoin…" autoFocus maxLength={40} />
      <Segmented<AssetKind>
        label="Type de ligne"
        options={[
          { id: 'etf', label: 'ETF' },
          { id: 'stock', label: 'Action' },
          { id: 'crypto', label: 'Crypto' },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind !== 'crypto' && (
        <TickerPicker
          ticker={ticker}
          initialQuery={name}
          onPick={(sec, p) => {
            setTicker(sec.symbol);
            if (!name.trim()) setName(sec.name.slice(0, 40));
            if (p !== undefined) setPrice(toText(p));
          }}
          onClear={() => setTicker('')}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quantité" value={qty} onChange={setQty} inputMode="decimal" placeholder="10" />
        <Field label="Prix d’achat" value={cost} onChange={setCost} inputMode="decimal" placeholder="95" suffix="€" />
      </div>
      <Field
        label="Cours actuel"
        value={price}
        onChange={setPrice}
        inputMode="decimal"
        placeholder="= prix d’achat"
        suffix="€"
        hint={
          kind === 'crypto' || ticker
            ? 'Facultatif : le cours se met à jour tout seul.'
            : 'Facultatif. À mettre à jour quand tu veux, en touchant « Cours ».'
        }
      />
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="press min-h-11 flex-1 rounded-2xl bg-surface-2 text-[13px] font-bold">
          Annuler
        </button>
        <button type="submit" disabled={!valid || busy} className="press min-h-11 flex-1 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink disabled:opacity-40">
          {holding ? 'Enregistrer' : 'Ajouter'}
        </button>
      </div>
    </form>
  );
}

/** Choix du titre coté (Vinci, ETF Monde…) pour que son cours se mette à jour tout seul. */
function TickerPicker({
  ticker,
  initialQuery,
  onPick,
  onClear,
}: {
  ticker: string;
  initialQuery: string;
  onPick: (sec: Security, price?: number) => void;
  onClear: () => void;
}) {
  const key = getQuotesKey();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Security[] | null>(null);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  if (!key) {
    return (
      <p className="rounded-2xl bg-surface-2 p-3 text-[12px] text-muted">
        Pour que le cours se mette à jour tout seul, ajoute ta clé gratuite dans Réglages, « Cours de la bourse ».
      </p>
    );
  }
  if (ticker) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-2 p-3">
        <p className="flex min-w-0 items-center gap-1.5 text-[13px] font-bold">
          <span className="size-1.5 shrink-0 rounded-full bg-income" aria-hidden="true" />
          <span className="truncate">Cours suivi : {ticker}</span>
        </p>
        <button type="button" onClick={onClear} aria-label="Ne plus suivre ce cours" className="press flex size-9 items-center justify-center rounded-full bg-surface">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  const search = async () => {
    const text = (query || initialQuery).trim();
    if (!text) return;
    setState({ busy: true });
    try {
      const found = (await searchSecurities(text, key)).filter((r) => r.currency === 'EUR');
      setResults(found);
      setState({ busy: false, error: found.length ? undefined : 'Aucun titre coté en euros trouvé. Essaie le code ISIN (sur ton relevé).' });
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : 'Recherche impossible.' });
    }
  };

  const pick = async (sec: Security) => {
    setState({ busy: true });
    let price: number | undefined;
    if (quotesLeft() > 0) {
      const r = await refreshQuotes([sec.symbol], true).catch(() => null);
      if (r && 'prices' in r) price = r.prices[sec.symbol];
    }
    setState({ busy: false });
    setResults(null);
    onPick(sec, price);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field
            label="Cours automatique (facultatif)"
            value={query}
            onChange={setQuery}
            placeholder={initialQuery || 'Nom, code ou ISIN'}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void search();
              }
            }}
          />
        </div>
        <button
          type="button"
          onClick={() => void search()}
          disabled={state.busy || !(query || initialQuery).trim()}
          aria-label="Chercher le titre"
          className="press flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface-2 disabled:opacity-40"
        >
          <Search size={18} aria-hidden="true" />
        </button>
      </div>
      {state.busy && <p className="text-[12px] text-muted">Recherche…</p>}
      {state.error && <p className="text-[12px] font-semibold text-danger">{state.error}</p>}
      {results && results.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="Titres trouvés">
          {results.map((r) => (
            <li key={r.symbol}>
              <button
                type="button"
                onClick={() => void pick(r)}
                className="press flex w-full items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-bold">{r.name}</span>
                  <span className="block text-[11px] text-muted">
                    {r.symbol}
                    {r.isin ? ` · ${r.isin}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-[12px] font-bold">Choisir</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
