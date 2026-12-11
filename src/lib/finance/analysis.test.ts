import { describe, expect, it } from 'vitest';
import { adviceFor, budgetHabits, investDeposits, investorProfile, portfolioContext, projectValue } from './analysis';
import type { Account, AccountOp, Transaction } from './types';

const deposit = (date: string, amount: number): AccountOp => ({ id: `d${date}`, date, kind: 'deposit', amount, label: 'Virement' });
const buy = (date: string, amount: number, label: string): AccountOp => ({ id: `b${date}${label}`, date, kind: 'buy', amount, label });

const pea = (over: Partial<Account> = {}): Account => ({
  id: 'pea',
  name: 'PEA',
  icon: 'trending-up',
  kind: 'invest',
  owner: 'me',
  cash: 50,
  holdings: [
    { id: 'h1', name: 'ETF Monde Test', asset: 'etf', quantity: 10, costPrice: 100, price: 120 },
    { id: 'h2', name: 'Action Test', asset: 'stock', quantity: 2, costPrice: 100, price: 100 },
  ],
  history: [
    ...['2026-07-05', '2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05'].map((d) => deposit(d, 250)),
    buy('2026-07-06', 2.5, 'Taxe TF Action Test'),
  ],
  ...over,
});

const livret: Account = { id: 'la', name: 'Livret A', icon: 'piggy-bank', kind: 'precaution', owner: 'me', value: 3000 };

const tx = (date: string, type: Transaction['type'], amount: number, category = 'divers'): Transaction => ({
  id: `${date}${type}${amount}`,
  type,
  name: category,
  category,
  amount,
  date,
});

describe('investDeposits', () => {
  it('compte les versements des relevés, mois par mois', () => {
    const months = investDeposits([pea()], [], '2026-12', 6);
    expect(months.map((m) => m.amount)).toEqual([250, 250, 250, 250, 250, 0]);
    expect(months[0]!.month).toBe('2026-07');
  });

  it('sans relevé, prend les virements d’épargne saisis ; compte joint à moitié', () => {
    const av: Account = { id: 'av', name: 'Assurance-vie', icon: 'shield', kind: 'invest', owner: 'joint', value: 1000 };
    const txs = [{ ...tx('2026-11-10', 'saving', 200), targetAccountId: 'av' }, { ...tx('2026-11-12', 'saving', 100), targetAccountId: 'autre' }];
    const months = investDeposits([av], txs, '2026-12', 2);
    expect(months.map((m) => m.amount)).toEqual([100, 0]);
  });
});

describe('investorProfile', () => {
  it('reconnaît un investisseur régulier et sa répartition', () => {
    const p = investorProfile([pea(), livret], [], '2026-12');
    // Décembre n'a pas encore son versement : il ne compte pas.
    expect(p.spanMonths).toBe(5);
    expect(p.activeMonths).toBe(5);
    expect(p.monthlyAverage).toBe(250);
    expect(p.regular).toBe(true);
    expect(p.title).toBe('Investisseur régulier');
    expect(p.tags).toContain('Surtout des ETF');
    expect(p.invested).toBe(1450);
    expect(p.total).toBe(4450);
    expect(p.allocation.map((s) => s.kind)).toEqual(['etf', 'stock', 'cash', 'precaution']);
    expect(p.lines[0]).toMatchObject({ name: 'ETF Monde Test', value: 1200 });
    expect(p.lines[1]!.share).toBeCloseTo(200 / 1400);
    expect(p.fees).toBeNull();
    // Versé 1 250 €, vaut 1 450 € : +200 €.
    expect(p.gain).toEqual({ amount: 200, pct: 0.16 });
  });

  it('frais lus dans les relevés', () => {
    const a = pea({ history: [deposit('2026-10-01', 1000), buy('2026-10-02', 1000, 'ETF Monde Test'), { id: 'f', date: '2026-10-02', kind: 'fee', amount: 15, label: 'Frais ETF Monde Test' }] });
    expect(investorProfile([a], [], '2026-12').fees).toEqual({ amount: 15, share: 0.015 });
  });

  it('sans placement : épargnant prudent', () => {
    const p = investorProfile([livret], [], '2026-12');
    expect(p.title).toBe('Épargnant prudent');
    expect(p.tags).toEqual(['Profil prudent']);
  });
});

describe('budgetHabits', () => {
  it('taux d’épargne et mois couverts par l’épargne de secours', () => {
    const txs = ['2026-09', '2026-10', '2026-11'].flatMap((m) => [tx(`${m}-01`, 'income', 2000, 'salaire'), tx(`${m}-10`, 'expense', 1500)]);
    // Le premier mois est partiel : on part d'un mois plus tôt.
    txs.push(tx('2026-08-28', 'expense', 10));
    const h = budgetHabits(txs, 3000, '2026-12');
    expect(h.savingsRate).toBeCloseTo(0.25);
    expect(h.monthlyExpenses).toBe(1500);
    expect(h.safetyMonths).toBe(2);
  });
});

describe('adviceFor', () => {
  const ids = (accounts: Account[], txs: Transaction[] = []) => {
    const p = investorProfile(accounts, txs, '2026-12');
    return adviceFor(accounts, p, budgetHabits(txs, p.precaution, '2026-12'), '2026-12-11').map((a) => a.id);
  };

  it('régularité, règle des 5 ans du PEA ; les alertes d’abord', () => {
    const a = ids([pea({ holdings: [{ id: 'h', name: 'Action Test', asset: 'stock', quantity: 10, costPrice: 100, price: 100 }] })]);
    expect(a[0]).toBe('concentration');
    expect(a).toContain('regular');
    expect(a).toContain('pea-5y-pea');
  });

  it('épargne de secours trop courte, liquidités qui dorment', () => {
    const txs = ['2026-09', '2026-10', '2026-11'].flatMap((m) => [tx(`${m}-01`, 'income', 2000, 'salaire'), tx(`${m}-10`, 'expense', 1500)]);
    txs.push(tx('2026-08-28', 'expense', 10));
    const a = ids([pea({ cash: 600 }), livret], txs);
    expect(a).toContain('safety-low');
    expect(a).toContain('idle-cash');
    expect(a).toContain('savings-rate-good');
  });

  it('Livret A au plafond', () => {
    expect(ids([{ ...livret, value: 23000 }])).toContain('livret-cap-la');
  });
});

describe('projectValue', () => {
  it('sans rendement : simple addition', () => {
    expect(projectValue(1000, 100, 0, 10)).toBe(13000);
  });
  it('avec intérêts composés', () => {
    // 1 000 € à 5 %/an pendant 10 ans : 1 628,89 €.
    expect(projectValue(1000, 0, 0.05, 10)).toBeCloseTo(1628.89, 1);
    expect(projectValue(0, 100, 0.05, 10)).toBeGreaterThan(12000);
  });
});

describe('portfolioContext', () => {
  it('résume le portefeuille sans donnée personnelle', () => {
    const accounts = [pea({ holdings: [{ id: 'h', name: 'ETF Monde Test', ticker: 'CW8.PA', asset: 'etf', quantity: 10, costPrice: 100, price: 120 }], number: '12345678901' }), livret];
    const p = investorProfile(accounts, [], '2026-12');
    const text = portfolioContext(accounts, p, budgetHabits([], p.precaution, '2026-12'));
    expect(text).toContain('Profil : Investisseur régulier');
    expect(text).toContain('- ETF Monde Test [CW8.PA], ETF : 1 200 € (+20 % vs prix d\'achat)');
    expect(text).toContain('- Liquidités : 50 €');
    expect(text).not.toContain('12345678901');
  });
});
