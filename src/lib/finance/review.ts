import { monthSummary } from './budget';
import { sum } from './money';
import { addMonths, monthOf } from './months';
import { transactionsForMonth } from './recurring';
import { SHIFTABLE_INCOME, type IncomeShift, type Month, type Transaction } from './types';

/**
 * Bilan d'un mois : l'app s'ouvre en fin de mois pour regarder le mois écoulé.
 * Tout se calcule à partir des opérations (récurrentes comprises).
 */

/**
 * Mois ouvert par défaut : le mois écoulé (c'est lui qu'on regarde pour faire le bilan),
 * sinon le dernier mois qui a des opérations, sinon le mois en cours.
 */
export function defaultReviewMonth(txs: readonly Transaction[], current: Month): Month {
  for (let i = 1; i < 24; i++) {
    const m = addMonths(current, -i);
    if (transactionsForMonth(txs, m).length > 0) return m;
  }
  return current;
}

/** Premier mois où l'app a des données (pour ne pas compter de faux mois vides dans les moyennes). */
export function firstMonth(txs: readonly Transaction[]): Month | null {
  if (txs.length === 0) return null;
  return txs.map((t) => monthOf(t.date)).sort()[0] ?? null;
}

/**
 * Mois incomplet : le tout premier mois de données, quand elles commencent après le 7
 * (ex. un relevé qui démarre le 27 octobre). On ne le compare à rien.
 */
export function isPartialMonth(txs: readonly Transaction[], month: Month): boolean {
  if (txs.length === 0) return false;
  const first = txs.map((t) => t.date).sort()[0]!;
  return monthOf(first) === month && Number(first.slice(8, 10)) > 7;
}

export interface TrendPoint {
  month: Month;
  income: number;
  expenses: number;
  savings: number;
  /** Mois sans aucune donnée (avant le début de l'app). */
  empty: boolean;
  /** Premier mois, commencé en cours de route. */
  partial: boolean;
}

/** Les `count` mois qui finissent par `end`, du plus ancien au plus récent. */
export function monthlyTrend(txs: readonly Transaction[], end: Month, count = 6): TrendPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(end, i - count + 1);
    const s = monthSummary(txs, month);
    return {
      month,
      income: s.income,
      expenses: s.expenses,
      savings: s.savings,
      empty: transactionsForMonth(txs, month).length === 0,
      partial: isPartialMonth(txs, month),
    };
  });
}

/** Dépenses moyennes des `count` mois précédant `month` (mois vides exclus) ; null si aucun. */
export function averageExpenses(txs: readonly Transaction[], month: Month, count = 3): number | null {
  const points = monthlyTrend(txs, addMonths(month, -1), count).filter((p) => !p.empty && !p.partial);
  if (points.length === 0) return null;
  return Math.round((sum(points.map((p) => p.expenses)) / points.length) * 100) / 100;
}

/** Le réglage « mois du salaire » s'applique-t-il à cette opération ? */
export function shouldCountNextMonth(tx: Pick<Transaction, 'type' | 'category' | 'date'>, shift: IncomeShift | undefined): boolean {
  return (
    !!shift?.enabled &&
    tx.type === 'income' &&
    (SHIFTABLE_INCOME as readonly string[]).includes(tx.category) &&
    Number(tx.date.slice(8, 10)) >= shift.fromDay
  );
}

/** Applique le réglage à une opération (ajoute ou retire le décalage). */
export function withIncomeShift<T extends Transaction>(tx: T, shift: IncomeShift | undefined): T {
  const next = shouldCountNextMonth(tx, shift);
  if (next === !!tx.countsNextMonth) return tx;
  const copy = { ...tx };
  if (next) copy.countsNextMonth = true;
  else delete copy.countsNextMonth;
  return copy;
}

/** Dépenses (nettes des remboursements) du 1er au jour `day` inclus. */
export function expensesUntilDay(txs: readonly Transaction[], month: Month, day: number): number {
  const limit = `${month}-${String(day).padStart(2, '0')}`;
  const list = transactionsForMonth(txs, month).filter((t) => t.date <= limit);
  return monthSummary(list, month).expenses;
}

export interface CategoryChange {
  category: string;
  amount: number;
  /** Même catégorie, mois précédent. */
  previous: number;
  /** Moyenne des mois précédents avec données (null si aucun). */
  average: number | null;
}

const expenseByCategory = (txs: readonly Transaction[], month: Month): Map<string, number> => {
  const map = new Map<string, number[]>();
  for (const t of transactionsForMonth(txs, month)) {
    if (t.type !== 'expense') continue;
    map.set(t.category, [...(map.get(t.category) ?? []), t.amount]);
  }
  return new Map([...map].map(([k, v]) => [k, sum(v)]));
};

/** Dépenses du mois par catégorie, comparées au mois précédent et à la moyenne. Triées par montant. */
export function categoryChanges(txs: readonly Transaction[], month: Month, lookback = 3): CategoryChange[] {
  const current = expenseByCategory(txs, month);
  const prevMonth = addMonths(month, -1);
  const previous = isPartialMonth(txs, prevMonth) ? new Map<string, number>() : expenseByCategory(txs, prevMonth);
  const history = monthlyTrend(txs, prevMonth, lookback)
    .filter((p) => !p.empty && !p.partial)
    .map((p) => expenseByCategory(txs, p.month));
  const ids = new Set([...current.keys(), ...previous.keys()]);
  return [...ids]
    .map((category) => ({
      category,
      amount: current.get(category) ?? 0,
      previous: previous.get(category) ?? 0,
      average: history.length
        ? Math.round((sum(history.map((h) => h.get(category) ?? 0)) / history.length) * 100) / 100
        : null,
    }))
    .sort((a, b) => b.amount - a.amount || b.previous - a.previous);
}

/** Écarts les plus marqués par rapport à la moyenne (au moins `minDelta` €). */
export function notableChanges(changes: readonly CategoryChange[], minDelta = 20): { up?: CategoryChange; down?: CategoryChange } {
  const withAvg = changes.filter((c) => c.average !== null);
  const delta = (c: CategoryChange) => c.amount - (c.average ?? 0);
  const up = [...withAvg].sort((a, b) => delta(b) - delta(a))[0];
  const down = [...withAvg].sort((a, b) => delta(a) - delta(b))[0];
  return {
    up: up && delta(up) >= minDelta ? up : undefined,
    down: down && -delta(down) >= minDelta ? down : undefined,
  };
}

/** Plus grosses dépenses du mois. */
export function largestExpenses(txs: readonly Transaction[], month: Month, count = 3): Transaction[] {
  return transactionsForMonth(txs, month)
    .filter((t) => t.type === 'expense')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, count);
}
