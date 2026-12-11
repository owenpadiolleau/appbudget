import { ArrowDownRight, ArrowUpRight, ChevronRight, CircleDashed, Lightbulb, Settings, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { Tab } from '../../components/BottomNav';
import { Card } from '../../components/ui/Card';
import { TrendBars } from '../../components/ui/TrendBars';
import { TxRow } from '../../components/ui/TxRow';
import { findCategory } from '../../data/categories';
import { monthAbbr, monthName, ofMonth } from '../../lib/dates';
import {
  addMonths,
  averageExpenses,
  categoryChanges,
  checkingBalance,
  currentMonth,
  defaultReviewMonth,
  expensesUntilDay,
  isPartialMonth,
  largestExpenses,
  monthSummary,
  monthlyTrend,
  netWorth,
  notableChanges,
  type Month,
  type Transaction,
} from '../../lib/finance';
import { formatEURRound, formatPct, formatSigned } from '../../lib/format';
import type { AppData } from '../../store/types';
import { MonthSwitcher } from '../budget/MonthSwitcher';
import { Avatar } from '../profils/Avatar';
import { activeProfile, firstName } from '../../store/profiles';
import { useApp } from '../../store/useApp';
import { backupDue } from '../../store/backup';
import { CountUp } from '../../components/ui/CountUp';

interface Props {
  data: AppData;
  onNavigate: (t: Tab) => void;
  onAdd: () => void;
  onImport: () => void;
  onOpenTx: (tx: Transaction) => void;
  onProfiles: () => void;
  /** Ouvre Budget sur un mois donné. */
  onOpenBudget: (month: Month) => void;
}

const toneVar = (tone: string) => (tone === 'income' ? 'var(--income)' : tone === 'saving' ? 'var(--saving)' : `var(--tone-${tone})`);

/** Écart en % (null si pas de base). */
const pctChange = (now: number, before: number | null) => (before && before > 0 ? (now - before) / before : null);

/** Pastille « ▲ 12 % » : une hausse de dépenses est mauvaise (rouge), une baisse est bonne (vert). */
function DeltaPill({ value, suffix, onDark = false }: { value: number; suffix: string; onDark?: boolean }) {
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const color = up ? 'var(--danger)' : 'var(--income)';
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold"
      style={{ background: `color-mix(in srgb, ${color} ${onDark ? 22 : 12}%, ${onDark ? 'var(--hero)' : 'var(--surface)'})`, color: onDark ? (up ? '#FCA5A5' : '#5EE0B5') : color }}
    >
      <Icon size={14} aria-hidden="true" />
      {formatPct(Math.abs(value))} {suffix}
    </span>
  );
}

export function AccueilScreen({ data, onNavigate, onAdd, onImport, onOpenTx, onOpenBudget, onProfiles }: Props) {
  const profileIndex = useApp((st) => st.profiles);
  const profile = activeProfile(profileIndex);
  const { transactions, accounts, checkingStartBalance } = data;
  const now = currentMonth();
  const [month, setMonth] = useState<Month>(() => defaultReviewMonth(transactions, now));
  const inProgress = month === now;
  const prev = addMonths(month, -1);

  const s = monthSummary(transactions, month);
  const before = monthSummary(transactions, prev);
  const average = averageExpenses(transactions, month);
  const today = new Date().getDate();
  const sameDayBefore = inProgress ? expensesUntilDay(transactions, prev, today) : null;
  const prevPartial = isPartialMonth(transactions, prev);
  const vsPrev = prevPartial ? null : pctChange(s.expenses, inProgress ? sameDayBefore : before.expenses);
  const trend = monthlyTrend(transactions, month >= addMonths(now, -5) ? now : addMonths(month, 2), 6);
  const changes = categoryChanges(transactions, month).filter((c) => c.amount > 0);
  const top = changes.slice(0, 5);
  const notable = notableChanges(changes);
  const biggest = largestExpenses(transactions, month, 3);

  const checking = checkingBalance(checkingStartBalance, transactions, now);
  const w = netWorth(accounts, checking, 'me');
  const invested = w.precaution + w.invest;
  const precautionPart = invested > 0 ? w.precaution / invested : 0;
  const costBasis = w.invest - w.marketGain;
  const empty = s.expenses === 0 && s.income === 0 && s.savings === 0;

  const insights: { text: string; color: string }[] = [];
  if (notable.up) {
    const label = findCategory(notable.up.category)?.category.label ?? notable.up.category;
    insights.push({
      text: `${label} : ${formatEURRound(notable.up.amount)}, soit ${formatEURRound(notable.up.amount - (notable.up.average ?? 0))} de plus que d'habitude.`,
      color: 'var(--danger)',
    });
  }
  if (notable.down && !inProgress) {
    const label = findCategory(notable.down.category)?.category.label ?? notable.down.category;
    insights.push({
      text: `${label} : ${formatEURRound((notable.down.average ?? 0) - notable.down.amount)} de moins que d'habitude. Bien joué !`,
      color: 'var(--income)',
    });
  }
  if (s.income > 0 && !inProgress) {
    const rate = s.result / s.income;
    insights.push(
      rate >= 0
        ? { text: `Tu as gardé ${formatPct(rate)} de tes revenus ce mois-ci.`, color: 'var(--income)' }
        : { text: `Tu as dépensé ${formatEURRound(-s.result)} de plus que tes revenus.`, color: 'var(--danger)' },
    );
  }

  return (
    <div className="stagger flex flex-col gap-3.5">
      <header className="rise flex items-end justify-between px-1 pt-2">
        <div>
          <p className="text-[13px] font-medium text-muted">{inProgress ? 'Mois en cours' : 'Bilan du mois'}</p>
          <h1 className="mt-0.5 text-[24px] font-extrabold tracking-tight">
            Bonjour{profileIndex.profiles.length > 1 || profile.name !== 'Moi' ? ` ${firstName(profile.name)}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {data.mode === 'demo' && (
            <button
              type="button"
              onClick={() => onNavigate('compte')}
              className="press min-h-8 rounded-full bg-surface px-3 text-[12px] font-bold whitespace-nowrap text-saving shadow-card"
            >
              Mode exemple
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('compte')}
            aria-label="Réglages"
            className="press flex size-10 items-center justify-center rounded-full bg-surface text-muted shadow-card lg:hidden"
          >
            <Settings size={19} aria-hidden="true" />
          </button>
          <button type="button" onClick={onProfiles} aria-label={`Profil : ${profile.name}. Changer de profil`} className="press rounded-full shadow-card">
            <Avatar profile={profile} size={40} />
          </button>
        </div>
      </header>

      {backupDue(data) && (
        <button
          type="button"
          onClick={() => onNavigate('compte')}
          className="press rise flex items-center gap-3 rounded-card bg-surface p-4 text-left shadow-card"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-warn">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold">{data.lastBackupAt ? 'Ta dernière sauvegarde date de plus d’un mois' : 'Pense à sauvegarder tes données'}</span>
            <span className="block text-[12px] text-muted">Elles ne sont que sur cet appareil. Une sauvegarde chiffrée prend 10 secondes.</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
        </button>
      )}

      <div className="rise">
        <MonthSwitcher month={month} max={now} onChange={setMonth} />
      </div>

      {/* Sur ordi : deux colonnes (le bilan à gauche, le détail à droite). Sur téléphone : une seule pile. */}
      <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
      <div className="flex flex-col gap-3.5 max-lg:contents">
      {/* Combien j'ai dépensé, et est-ce plus ou moins que d'habitude ? */}
      <section className="rise flex flex-col gap-3 rounded-card bg-hero p-5 text-hero-ink">
        <span className="text-[13px] font-semibold text-hero-muted">
          {inProgress ? `Dépensé depuis le 1er ${monthName(month)}` : `Dépensé en ${monthName(month)}`}
        </span>
        <span className="tabular text-[40px] leading-none font-extrabold tracking-tight"><CountUp value={s.expenses} format={formatEURRound} /></span>
        <div className="flex flex-wrap items-center gap-2">
          {vsPrev !== null && (
            <DeltaPill value={vsPrev} suffix={inProgress ? `vs même date ${ofMonth(prev)}` : `vs ${monthName(prev)}`} onDark />
          )}
          {average !== null && !inProgress && (
            <span className="text-[12px] font-semibold text-hero-muted">Moyenne : {formatEURRound(average)}/mois</span>
          )}
        </div>
        <dl className="mt-1 grid grid-cols-3 border-t border-white/10 pt-3">
          {[
            { label: 'Entrées', value: formatEURRound(s.income), color: '#5EE0B5' },
            { label: s.savings < 0 ? 'Repris (épargne)' : 'Mis de côté', value: formatEURRound(Math.abs(s.savings)), color: '#A79BFF' },
            { label: 'Résultat', value: formatSigned(Math.round(s.result)).replace(',00', ''), color: s.result >= 0 ? '#5EE0B5' : '#FCA5A5' },
          ].map((k, i) => (
            <div key={k.label} className={i === 1 ? 'border-x border-white/10 text-center' : i === 2 ? 'text-right' : ''}>
              <dt className="text-[11px] font-semibold text-hero-muted">{k.label}</dt>
              <dd className="tabular mt-0.5 text-[16px] font-extrabold" style={{ color: k.color }}>
                {k.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {empty ? (
        <Card className="rise flex flex-col items-center gap-2 p-6 text-center">
          <p className="text-[15px] font-bold">Rien en {monthName(month)} pour l'instant</p>
          <p className="text-[13px] text-muted">Touche le + pour ajouter une dépense ou déposer ton relevé.</p>
          <div className="mt-1 flex gap-2">
            <button type="button" onClick={onAdd} className="press min-h-10 rounded-full bg-accent px-4 text-[13px] font-bold text-accent-ink">
              Ajouter
            </button>
            <button type="button" onClick={onImport} className="press min-h-10 rounded-full bg-surface-2 px-4 text-[13px] font-bold">
              Importer un relevé
            </button>
          </div>
        </Card>
      ) : (
        <>
          <Card className="rise flex flex-col gap-3 p-5">
            <h2 className="text-[15px] font-extrabold">Dépenses sur 6 mois</h2>
            <TrendBars points={trend} selected={month} onSelect={setMonth} />
          </Card>

          {insights.length > 0 && (
            <Card className="rise flex flex-col gap-2.5 p-5">
              <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
                <Lightbulb size={18} className="text-warn" aria-hidden="true" /> À retenir
              </h2>
              <ul className="flex flex-col gap-2">
                {insights.map((i) => (
                  <li key={i.text} className="flex gap-2.5 text-[13px] leading-snug">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: i.color }} />
                    {i.text}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
      </div>

      <div className="flex flex-col gap-3.5 max-lg:contents">
      {!empty && (
        <>
          {top.length > 0 && (
            <Card className="rise flex flex-col gap-1 px-5 pt-4 pb-2">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-extrabold">
                  Où est parti l'argent
                  {!prevPartial && <span className="block text-[11px] font-semibold text-muted">Écart vs {monthName(prev)}</span>}
                </h2>
                <button type="button" onClick={() => onOpenBudget(month)} className="press min-h-11 px-1 text-[13px] font-bold text-income">
                  Détail
                </button>
              </div>
              <ul className="flex flex-col">
                {top.map((c) => {
                  const found = findCategory(c.category);
                  const Icon = found?.category.icon ?? CircleDashed;
                  const color = toneVar(found?.tone ?? 'slate');
                  const diff = c.amount - c.previous;
                  return (
                    <li key={c.category} className="flex items-center gap-3 py-2">
                      <span
                        className="flex size-10 shrink-0 items-center justify-center rounded-full"
                        style={{ background: `color-mix(in srgb, ${color} 13%, var(--surface))`, color }}
                      >
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14px] font-bold">{found?.category.label ?? c.category}</span>
                          <span className="tabular text-[14px] font-extrabold">{formatEURRound(c.amount)}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                            <div className="grow-x h-full rounded-full" style={{ width: `${(c.amount / Math.max(s.expenses, c.amount)) * 100}%`, background: color }} />
                          </div>
                          {c.previous > 0 && Math.abs(diff) >= 1 && (
                            <span
                              className="tabular w-[52px] shrink-0 text-right text-[11px] font-bold"
                              style={{ color: diff > 0 ? 'var(--danger)' : 'var(--income)' }}
                              title={`vs ${monthAbbr(prev)}`}
                            >
                              {diff > 0 ? '+' : '−'}
                              {formatEURRound(Math.abs(diff))}
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          {biggest.length > 0 && (
            <Card className="rise px-4 pt-3.5 pb-2">
              <div className="flex items-center justify-between pb-1">
                <h2 className="text-[15px] font-extrabold">Plus grosses dépenses</h2>
                <button type="button" onClick={() => onOpenBudget(month)} className="press min-h-11 px-1 text-[13px] font-bold text-income">
                  Tout voir
                </button>
              </div>
              <ul>
                {biggest.map((t) => (
                  <TxRow key={t.id} tx={t} onClick={onOpenTx} />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <button
        type="button"
        onClick={() => onNavigate('patrimoine')}
        className="press rise flex flex-col gap-3 rounded-card bg-surface p-5 text-left shadow-card"
      >
        <div className="flex w-full items-center justify-between">
          <span className="text-[13px] font-semibold text-muted">Patrimoine net aujourd'hui</span>
          <ChevronRight size={18} className="text-muted" aria-hidden="true" />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="tabular text-[28px] leading-none font-extrabold tracking-tight">{formatEURRound(w.total)}</span>
          {w.marketGain !== 0 && (
            <span className={`tabular text-[12px] font-bold ${w.marketGain >= 0 ? 'text-income' : 'text-danger'}`}>
              {formatSigned(w.marketGain)} en bourse
              {costBasis > 0 && ` · ${formatPct(w.marketGain / costBasis)}`}
            </span>
          )}
        </div>
        <div className="flex h-1.5 w-full gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
          {invested > 0 ? (
            <>
              <div className="rounded-full bg-precaution" style={{ flex: precautionPart }} />
              <div className="rounded-full bg-saving" style={{ flex: 1 - precautionPart }} />
            </>
          ) : (
            <div className="flex-1 rounded-full bg-line" />
          )}
        </div>
        <div className="flex gap-4 text-[12px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-precaution" />
            Épargne {formatEURRound(w.precaution)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-saving" />
            Investi {formatEURRound(w.invest)}
          </span>
        </div>
      </button>
      </div>
      </div>
    </div>
  );
}
