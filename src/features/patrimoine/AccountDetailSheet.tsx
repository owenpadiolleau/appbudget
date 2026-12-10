import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Field } from '../../components/ui/Field';
import { Sheet } from '../../components/ui/Sheet';
import { accountIcon } from '../../data/accountIcons';
import {
  accountGain,
  accountGainPct,
  accountValue,
  holdingGain,
  holdingGainPct,
  holdingValue,
  isPortfolio,
  type Account,
  type Holding,
} from '../../lib/finance';
import { formatEUR, formatPct, formatSigned } from '../../lib/format';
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
  | { kind: 'holding'; holding?: Holding; prefill?: { name: string; invested: number } }
  | { kind: 'price'; holding: Holding }
  | { kind: 'sell'; holding: Holding };

const gainColor = (n: number) => (n >= 0 ? 'var(--income)' : 'var(--danger)');
const toText = (n: number) => String(n).replace('.', ',');

/** Détail d'un compte : valeur, objectif, et pour un compte-titres ses lignes. */
export function AccountDetailSheet({ account, onClose, onEdit, onToast, onImport }: Props) {
  const apply = useApp((s) => s.apply);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const Icon = accountIcon(account.icon);
  const value = accountValue(account);
  const portfolio = isPortfolio(account);
  const gain = accountGain(account);
  const gainPct = accountGainPct(account);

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
          <span className="tabular font-display text-[38px] leading-tight font-extrabold tracking-tight">{formatEUR(value)}</span>
          {portfolio && (account.holdings?.length ?? 0) > 0 && (
            <span className="tabular text-[13px] font-bold" style={{ color: gainColor(gain) }}>
              {formatSigned(gain)} · {formatPct(gainPct)} de plus-value
            </span>
          )}
        </div>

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
            <h3 className="text-[15px] font-extrabold">Lignes</h3>
            {(account.holdings ?? []).length === 0 && (
              <p className="rounded-2xl bg-surface-2 p-4 text-center text-[13px] text-muted">
                Ajoute tes actions, ETF ou cryptos pour suivre leur plus-value.
              </p>
            )}
            {(account.holdings ?? []).map((h) => {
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
                        apply((d) => upsertHolding(d, account.id, { ...h, price: v }));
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
  const q = parseAmount(qty);
  const c = parseAmount(cost);
  const p = price.trim() === '' ? c : parseAmount(price);
  const valid = name.trim() !== '' && q !== null && q > 0 && c !== null && c >= 0 && p !== null && p >= 0;

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-line p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || q === null || c === null || p === null) return;
        onSubmit({ id: holding?.id ?? crypto.randomUUID(), name: name.trim(), quantity: q, costPrice: c, price: p });
      }}
    >
      <p className="text-[15px] font-extrabold">{holding ? 'Modifier la ligne' : 'Nouvelle ligne'}</p>
      {prefill && (
        <p className="-mt-2 text-[12px] text-muted">
          {formatEUR(prefill.invested)} investis d'après tes relevés. Indique le nombre de titres : le prix d'achat se calcule tout seul.
        </p>
      )}
      <Field label="Nom" value={name} onChange={setName} placeholder="ETF MSCI World, Bitcoin…" autoFocus maxLength={40} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quantité" value={qty} onChange={setQty} inputMode="decimal" placeholder="10" />
        <Field label="Prix d’achat" value={cost} onChange={setCost} inputMode="decimal" placeholder="95" suffix="€" />
      </div>
      <Field label="Cours actuel" value={price} onChange={setPrice} inputMode="decimal" placeholder="= prix d’achat" suffix="€" hint="Facultatif. À mettre à jour quand tu veux." />
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="press min-h-11 flex-1 rounded-2xl bg-surface-2 text-[13px] font-bold">
          Annuler
        </button>
        <button type="submit" disabled={!valid} className="press min-h-11 flex-1 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink disabled:opacity-40">
          {holding ? 'Enregistrer' : 'Ajouter'}
        </button>
      </div>
    </form>
  );
}
