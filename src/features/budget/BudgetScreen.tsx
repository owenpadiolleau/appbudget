import { ChevronDown, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Donut } from '../../components/ui/Donut';
import { TxRow } from '../../components/ui/TxRow';
import { EXPENSE_FAMILIES, findCategory, findFamily } from '../../data/categories';
import { formatDay } from '../../lib/dates';
import {
  currentMonth,
  defaultReviewMonth,
  flowOf,
  type Flow,
  monthSummary,
  spendingByFamily,
  transactionsForMonth,
  type Month,
  type Transaction,
} from '../../lib/finance';
import { formatEUR, formatEURRound, formatPct } from '../../lib/format';
import type { AppData } from '../../store/types';
import { MonthSwitcher } from './MonthSwitcher';
import { CountUp } from '../../components/ui/CountUp';

interface Props {
  data: AppData;
  onOpenTx: (tx: Transaction) => void;
  onAdd: () => void;
  /** Mois affiché à l'ouverture (par défaut le mois en cours). */
  initialMonth?: Month;
}

const tone = (t: string) => `var(--tone-${t})`;

/** Opérations affichées avant « Voir plus » (on garde les journées entières). */
const OPS_PREVIEW = 12;

export function BudgetScreen({ data, onOpenTx, onAdd, initialMonth }: Props) {
  const now = currentMonth();
  // Comme l'accueil : on ouvre sur le dernier mois qui a des opérations (le mois écoulé en début de mois).
  const [month, setMonth] = useState<Month>(initialMonth && initialMonth <= now ? initialMonth : defaultReviewMonth(data.transactions, now));
  const [open, setOpen] = useState<string | null>(null);
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [showAllCat, setShowAllCat] = useState(false);
  /** Filtre de la liste des opérations (toucher Revenus, Dépenses ou Épargne). */
  const [filter, setFilter] = useState<Flow | null>(null);
  const opsCard = useRef<HTMLDivElement>(null);
  /** Liste courte par défaut ; « Voir plus » l'ouvre pour ce mois et ce filtre. */
  const [allOpsFor, setAllOpsFor] = useState<string | null>(null);

  const s = monthSummary(data.transactions, month);
  const families = spendingByFamily(data.transactions, month, EXPENSE_FAMILIES);
  const txs = transactionsForMonth(data.transactions, month);
  const listed = filter ? txs.filter((t) => flowOf(t) === filter) : txs;
  const base = s.income > 0 ? s.income : s.expenses;
  const maxFlow = Math.max(s.income, s.expenses, s.savings, 1);

  // Opérations regroupées par jour (liste déjà triée du plus récent au plus ancien).
  const byDay: { date: string; items: Transaction[] }[] = [];
  for (const t of listed) {
    const last = byDay[byDay.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else byDay.push({ date: t.date, items: [t] });
  }
  const opsKey = `${month}|${filter ?? ''}`;
  let shown = byDay;
  if (allOpsFor !== opsKey) {
    let count = 0;
    const cut = byDay.findIndex((d) => (count += d.items.length) >= OPS_PREVIEW);
    if (cut !== -1) shown = byDay.slice(0, cut + 1);
  }
  const hiddenOps = listed.length - shown.reduce((n, d) => n + d.items.length, 0);

  const flows = [
    { id: 'income' as const, label: 'Revenus', value: s.income, color: 'var(--income)' },
    { id: 'expense' as const, label: 'Dépenses', value: s.expenses, color: 'var(--expense)' },
    { id: 'saving' as const, label: 'Épargne', value: s.savings, color: 'var(--saving)' },
  ];
  const showFlow = (f: Flow) => {
    setFilter(f);
    // Sur téléphone la liste est plus bas : on y descend. Sur ordi elle est déjà à côté.
    requestAnimationFrame(() => opsCard.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <div className="stagger flex flex-col gap-3.5">
      <h1 className="rise px-1 pt-2 text-[24px] font-extrabold tracking-tight">Budget</h1>
      <div className="rise">
        <MonthSwitcher month={month} max={now} onChange={setMonth} />
      </div>

      <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
      <div className="flex flex-col gap-3.5 max-lg:contents">
      <Card className="rise flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-muted">Résultat du mois</p>
            <p
              className="tabular text-[34px] leading-tight font-extrabold tracking-tight"
              style={{ color: s.result >= 0 ? 'var(--income)' : 'var(--danger)' }}
            >
              {s.result > 0 ? '+' : s.result < 0 ? '−' : ''}
              <CountUp value={Math.abs(s.result)} format={formatEURRound} />
            </p>
          </div>
          <div className="shrink-0 rounded-2xl bg-surface-2 px-3 py-2 text-right">
            <p className="text-[11px] font-semibold whitespace-nowrap text-muted">Taux d’épargne</p>
            <p className="tabular text-[17px] font-extrabold">{formatPct(s.savingsRate)}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2.5">
          {flows.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => showFlow(f.id)}
              aria-label={`${f.label} : ${formatEUR(f.value)}, voir les opérations`}
              className="press -mx-2 flex flex-col gap-1 rounded-xl px-2 py-1 text-left hover:bg-surface-2"
            >
              <div className="flex w-full items-center justify-between gap-2 text-[13px]">
                <span className="font-semibold text-muted">{f.label}</span>
                <span className="flex items-center gap-1">
                  <span className="tabular font-bold">{formatEUR(f.value)}</span>
                  <ChevronRight size={14} className="text-muted" aria-hidden="true" />
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
                <div
                  className="grow-x h-full rounded-full transition-[width] duration-700"
                  style={{ width: `${(f.value / maxFlow) * 100}%`, background: f.color }}
                />
              </div>
            </button>
          ))}
        </div>
      </Card>

      <Card className="rise flex flex-col gap-4 p-5">
        <h2 className="text-[17px] font-extrabold">Où part l’argent ?</h2>
        {families.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-muted">Aucune dépense ce mois-ci.</p>
        ) : (
          <>
            <div className="flex justify-center">
              <Donut
                key={month}
                label="Répartition des dépenses par famille"
                segments={families.map((f) => ({ id: f.id, value: f.amount, color: tone(findFamily(f.id)?.tone ?? 'blue') }))}
              >
                <span className="text-[11px] font-semibold text-muted">Dépenses</span>
                <span className="tabular text-[22px] font-extrabold tracking-tight"><CountUp value={s.expenses} format={formatEURRound} /></span>
                {s.income > 0 && (
                  <span className="text-[11px] font-semibold text-muted">{formatPct(s.expenses / s.income)} des revenus</span>
                )}
              </Donut>
            </div>
            <ul className="flex flex-col gap-1">
              {families.map((f) => {
                const fam = findFamily(f.id);
                const Icon = fam?.icon;
                const color = tone(fam?.tone ?? 'blue');
                const expanded = open === f.id;
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => setOpen(expanded ? null : f.id)}
                      aria-expanded={expanded}
                      className="press flex w-full items-center gap-3 py-2 text-left"
                    >
                      <span
                        className="flex size-10 shrink-0 items-center justify-center rounded-full"
                        style={{ background: `color-mix(in srgb, ${color} 13%, var(--surface))`, color }}
                      >
                        {Icon && <Icon size={19} aria-hidden="true" />}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14px] font-bold">{f.label}</span>
                          <span className="tabular text-[14px] font-extrabold">{formatEUR(f.amount)}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                            <span className="grow-x block h-full rounded-full" style={{ width: `${Math.min(1, f.share) * 100}%`, background: color }} />
                          </span>
                          <span className="tabular w-12 text-right text-[11px] font-semibold text-muted">{formatPct(f.share)}</span>
                        </span>
                      </span>
                      <ChevronDown
                        size={16}
                        className={`shrink-0 text-muted transition-transform ${expanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                    {expanded && (
                      <ul className="expand mb-1 ml-[52px] flex flex-col gap-1 border-l-2 pl-3" style={{ borderColor: `color-mix(in srgb, ${color} 30%, transparent)` }}>
                        {f.categories.map((c) => {
                          const CatIcon = findCategory(c.id)?.category.icon;
                          const catOpen = openCat === c.id;
                          const ops = catOpen ? txs.filter((t) => t.type === 'expense' && t.category === c.id) : [];
                          const shown = showAllCat ? ops : ops.slice(0, 8);
                          return (
                            <li key={c.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenCat(catOpen ? null : c.id);
                                  setShowAllCat(false);
                                }}
                                aria-expanded={catOpen}
                                className="press flex min-h-10 w-full items-center gap-2 text-left text-[13px]"
                              >
                                {CatIcon && <CatIcon size={15} className="shrink-0 text-muted" aria-hidden="true" />}
                                <span className="flex-1 truncate font-semibold">{c.label}</span>
                                <span className="tabular font-bold">{formatEUR(c.amount)}</span>
                                <span className="tabular w-10 text-right text-[11px] text-muted">{formatPct(c.share)}</span>
                                <ChevronDown
                                  size={14}
                                  className={`shrink-0 text-muted transition-transform ${catOpen ? 'rotate-180' : ''}`}
                                  aria-hidden="true"
                                />
                              </button>
                              {catOpen && (
                                <ul className="expand mb-2 flex flex-col gap-0.5 rounded-2xl bg-surface-2 p-1.5" aria-label={`Opérations : ${c.label}`}>
                                  {shown.map((t) => (
                                    <li key={t.id}>
                                      <button
                                        type="button"
                                        onClick={() => onOpenTx(t)}
                                        className="press flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left"
                                      >
                                        <span className="min-w-0 flex-1">
                                          <span className="block truncate text-[13px] font-semibold">{t.name}</span>
                                          <span className="block text-[11px] text-muted first-letter:uppercase">{formatDay(t.date)}</span>
                                        </span>
                                        <span className="tabular shrink-0 text-[13px] font-bold">{formatEUR(t.amount)}</span>
                                      </button>
                                    </li>
                                  ))}
                                  {ops.length > shown.length && (
                                    <li>
                                      <button
                                        type="button"
                                        onClick={() => setShowAllCat(true)}
                                        className="press min-h-10 w-full text-center text-[12px] font-bold text-accent"
                                      >
                                        Voir les {ops.length - shown.length} autres
                                      </button>
                                    </li>
                                  )}
                                </ul>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            {base === s.expenses && s.income === 0 && (
              <p className="text-[11px] text-muted">Pas de revenu ce mois-ci : les parts sont calculées sur les dépenses.</p>
            )}
          </>
        )}
      </Card>
      </div>

      <div ref={opsCard} className="scroll-mt-4">
      <Card className="rise px-4 pt-4 pb-2">
        <h2 className="pb-1 text-[17px] font-extrabold">Opérations</h2>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1.5" role="group" aria-label="Filtrer les opérations">
          {[{ id: null, label: 'Tout' }, ...flows].map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.label}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={`press min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold ${active ? 'bg-ink text-surface' : 'bg-surface-2 text-muted'}`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        {byDay.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-[14px] font-bold">{filter ? 'Aucune opération de ce type ce mois-ci' : 'Rien ce mois-ci'}</p>
            {month === now && !filter && (
              <button type="button" onClick={onAdd} className="press min-h-10 rounded-full bg-accent px-4 text-[13px] font-bold text-accent-ink">
                Ajouter une opération
              </button>
            )}
          </div>
        ) : (
          shown.map((d) => (
            <section key={d.date} className="pt-2">
              <h3 className="text-[12px] font-bold text-muted first-letter:uppercase">{formatDay(d.date)}</h3>
              <ul>
                {d.items.map((t) => (
                  <TxRow key={t.id} tx={t} onClick={onOpenTx} hideDate />
                ))}
              </ul>
            </section>
          ))
        )}
        {hiddenOps > 0 && (
          <button type="button" onClick={() => setAllOpsFor(opsKey)} className="press min-h-11 w-full text-[13px] font-bold text-accent">
            Voir les {hiddenOps} autres opérations
          </button>
        )}
      </Card>
      </div>
      </div>
    </div>
  );
}
