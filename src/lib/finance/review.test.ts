import { describe, expect, it } from 'vitest';
import {
  averageExpenses,
  categoryChanges,
  defaultReviewMonth,
  expensesUntilDay,
  largestExpenses,
  monthlyTrend,
  notableChanges,
  type Transaction,
} from '.';

let n = 0;
const tx = (date: string, amount: number, category = 'supermarche', type: Transaction['type'] = 'expense'): Transaction => ({
  id: `t${n++}`,
  type,
  name: category,
  category,
  amount,
  date,
});

const txs: Transaction[] = [
  tx('2026-09-05', 100),
  tx('2026-09-10', 1500, 'salaire', 'income'),
  tx('2026-10-05', 200),
  tx('2026-10-12', 50, 'restaurants'),
  tx('2026-11-03', 120),
  tx('2026-11-04', 300, 'restaurants'),
  tx('2026-11-20', 40, 'remboursement', 'income'),
];

describe('bilan du mois', () => {
  it('ouvre sur le dernier mois avec des opérations', () => {
    expect(defaultReviewMonth(txs, '2026-12')).toBe('2026-11');
    expect(defaultReviewMonth([], '2026-12')).toBe('2026-12');
  });
  it('donne la tendance des derniers mois', () => {
    const t = monthlyTrend(txs, '2026-11', 4);
    expect(t.map((p) => p.month)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11']);
    expect(t.map((p) => p.expenses)).toEqual([0, 100, 250, 380]);
    expect(t[0]!.empty).toBe(true);
  });
  it('moyenne sans compter les mois vides', () => {
    expect(averageExpenses(txs, '2026-11', 3)).toBe(175);
    expect(averageExpenses(txs, '2026-09', 3)).toBeNull();
  });
  it('dépenses à date, remboursements déduits', () => {
    expect(expensesUntilDay(txs, '2026-11', 3)).toBe(120);
    expect(expensesUntilDay(txs, '2026-11', 30)).toBe(380);
  });
  it('compare les catégories et repère les écarts', () => {
    const c = categoryChanges(txs, '2026-11');
    expect(c[0]).toEqual({ category: 'restaurants', amount: 300, previous: 50, average: 25 });
    expect(c[1]).toEqual({ category: 'supermarche', amount: 120, previous: 200, average: 150 });
    const { up, down } = notableChanges(c);
    expect(up?.category).toBe('restaurants');
    expect(down?.category).toBe('supermarche');
  });
  it('ignore un premier mois commencé en cours de route', () => {
    const late = [tx('2026-10-27', 50), tx('2026-11-05', 400)];
    expect(averageExpenses(late, '2026-11')).toBeNull();
    expect(categoryChanges(late, '2026-11')[0]).toMatchObject({ previous: 0, average: null });
    expect(monthlyTrend(late, '2026-11', 2).map((p) => p.partial)).toEqual([true, false]);
  });
  it('plus grosses dépenses', () => {
    expect(largestExpenses(txs, '2026-11', 1).map((t) => t.amount)).toEqual([300]);
  });
});
