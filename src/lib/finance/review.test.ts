import { describe, expect, it } from 'vitest';
import {
  averageExpenses,
  checkingEffectsUntil,
  monthSummary,
  shouldCountNextMonth,
  transactionsForMonth,
  withIncomeShift,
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
  it('ouvre sur le mois écoulé, sinon le mois en cours', () => {
    expect(defaultReviewMonth(txs, '2026-12')).toBe('2026-11');
    expect(defaultReviewMonth([], '2026-12')).toBe('2026-12');
    expect(defaultReviewMonth([...txs, tx('2026-12-02', 10)], '2026-12')).toBe('2026-11');
    expect(defaultReviewMonth([tx('2026-12-02', 10)], '2026-12')).toBe('2026-12');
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

describe('mois du salaire', () => {
  const shift = { enabled: true, fromDay: 20 };
  it('compte le salaire de fin de mois dans le mois suivant', () => {
    const salary = withIncomeShift(tx('2026-10-27', 1500, 'salaire', 'income'), shift);
    expect(salary.countsNextMonth).toBe(true);
    expect(monthSummary([salary], '2026-10').income).toBe(0);
    expect(monthSummary([salary], '2026-11').income).toBe(1500);
  });
  it('ne touche pas aux remboursements, aux revenus du début de mois, ni sans réglage', () => {
    expect(shouldCountNextMonth(tx('2026-10-27', 30, 'remboursement', 'income'), shift)).toBe(false);
    expect(shouldCountNextMonth(tx('2026-10-05', 1500, 'salaire', 'income'), shift)).toBe(false);
    expect(shouldCountNextMonth(tx('2026-10-27', 1500, 'salaire', 'income'), { enabled: false, fromDay: 20 })).toBe(false);
    const shifted = { ...tx('2026-10-27', 1500, 'salaire', 'income'), countsNextMonth: true };
    expect(withIncomeShift(shifted, undefined).countsNextMonth).toBeUndefined();
  });
  it('décale aussi chaque mois un salaire récurrent, sans changer le solde du compte courant', () => {
    const rec = { ...tx('2026-10-27', 1500, 'salaire', 'income'), recurring: true, countsNextMonth: true };
    expect(transactionsForMonth([rec], '2026-12')[0]?.date).toBe('2026-11-27');
    expect(transactionsForMonth([rec], '2026-10')).toEqual([]);
    expect(checkingEffectsUntil([rec], '2026-11-30')).toBe(3000);
  });
});
