import { sum } from './money';
import { transactionsForMonth } from './recurring';
import { REFUND_CATEGORY, type Month, type Transaction, type TxType } from './types';

export type BudgetLevel = 'ok' | 'warn' | 'over';

export interface MonthSummary {
  /** Revenus, hors remboursements. */
  income: number;
  /** Dépenses, moins les remboursements reçus. */
  expenses: number;
  /** Épargne nette : versements − retraits d'épargne. */
  savings: number;
  /** Revenus − dépenses (comme dans le tableur). */
  result: number;
  /** Résultat / revenus, `null` si aucun revenu (afficher « — »). */
  savingsRate: number | null;
  /** Revenus − dépenses − épargne. */
  remaining: number;
  /** (Dépenses + épargne) / revenus, borné entre 0 et 1. */
  budgetUsed: number;
  budgetLevel: BudgetLevel;
}

const total = (txs: readonly Transaction[], type: TxType): number =>
  sum(txs.filter((t) => t.type === type).map((t) => t.amount));

export function budgetLevel(used: number): BudgetLevel {
  if (used < 0.6) return 'ok';
  if (used < 0.85) return 'warn';
  return 'over';
}

export type Flow = 'income' | 'expense' | 'saving';

/** Ligne du « Résultat du mois » à laquelle une opération contribue (un remboursement vient en déduction des dépenses). */
export function flowOf(t: Transaction): Flow {
  if (t.type === 'saving' || t.type === 'withdrawal') return 'saving';
  if (t.type === 'income') return t.category === REFUND_CATEGORY ? 'expense' : 'income';
  return 'expense';
}

export function monthSummary(txs: readonly Transaction[], month: Month): MonthSummary {
  const list = transactionsForMonth(txs, month);
  const isRefund = (t: Transaction) => t.type === 'income' && t.category === REFUND_CATEGORY;
  const refunds = sum(list.filter(isRefund).map((t) => t.amount));
  const income = sum(list.filter((t) => t.type === 'income' && !isRefund(t)).map((t) => t.amount));
  const expenses = sum([total(list, 'expense'), -refunds]);
  const savings = sum([total(list, 'saving'), -total(list, 'withdrawal')]);
  const result = sum([income, -expenses]);
  const remaining = sum([income, -expenses, -savings]);
  const spent = Math.max(0, sum([expenses, savings]));

  let budgetUsed: number;
  if (income === 0) budgetUsed = spent > 0 ? 1 : 0;
  else budgetUsed = Math.min(1, Math.max(0, spent / income));

  return {
    income,
    expenses,
    savings,
    result,
    savingsRate: income === 0 ? null : result / income,
    remaining,
    budgetUsed,
    budgetLevel: budgetLevel(budgetUsed),
  };
}

export interface CategoryFamily {
  id: string;
  label: string;
  categories: readonly { id: string; label: string }[];
}

export interface CategoryShare {
  id: string;
  label: string;
  amount: number;
  /** Part des revenus (ou des dépenses si aucun revenu). */
  share: number;
}

export interface FamilyShare extends CategoryShare {
  categories: CategoryShare[];
}

/**
 * « Où part l'argent ? » : dépenses du mois par famille, triées par montant décroissant.
 * Part = montant / revenus ; si aucun revenu, on prend les dépenses comme base.
 * Les familles sans dépense sont omises.
 */
export function spendingByFamily(
  txs: readonly Transaction[],
  month: Month,
  families: readonly CategoryFamily[],
): FamilyShare[] {
  const list = transactionsForMonth(txs, month);
  const { income, expenses } = monthSummary(txs, month);
  const base = income > 0 ? income : expenses;
  const share = (amount: number) => (base > 0 ? amount / base : 0);

  const byCategory = new Map<string, number[]>();
  for (const t of list) {
    if (t.type !== 'expense') continue;
    const arr = byCategory.get(t.category) ?? [];
    arr.push(t.amount);
    byCategory.set(t.category, arr);
  }

  return families
    .map((f) => {
      const categories = f.categories
        .map((c) => {
          const amount = sum(byCategory.get(c.id) ?? []);
          return { id: c.id, label: c.label, amount, share: share(amount) };
        })
        .filter((c) => c.amount > 0)
        .sort((a, b) => b.amount - a.amount);
      const amount = sum(categories.map((c) => c.amount));
      return { id: f.id, label: f.label, amount, share: share(amount), categories };
    })
    .filter((f) => f.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}
