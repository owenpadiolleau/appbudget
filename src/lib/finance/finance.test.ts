import { describe, expect, it } from 'vitest';
import {
  accountGain,
  accountGainPct,
  accountValue,
  addMonths,
  budgetLevel,
  canReceiveSaving,
  checkingBalance,
  creditAccount,
  holdingGainPct,
  monthSummary,
  flowOf,
  monthsInclusive,
  netWorth,
  ownerShare,
  recalibrateStartBalance,
  sellHolding,
  spendingByFamily,
  sum,
  transactionsForMonth,
  type Account,
  type Transaction,
} from './index';

let n = 0;
const tx = (p: Partial<Transaction> & Pick<Transaction, 'type' | 'amount' | 'date'>): Transaction => ({
  id: `t${++n}`,
  name: p.category ?? 'x',
  category: 'divers',
  ...p,
});

describe('argent et mois', () => {
  it('additionne au centime près', () => {
    expect(sum([0.1, 0.2])).toBe(0.3);
    expect(sum([19.99, 0.01, -5])).toBe(15);
  });
  it('gère les changements d’année', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(monthsInclusive('2026-11', '2027-02')).toBe(4);
    expect(monthsInclusive('2026-05', '2026-04')).toBe(0);
  });
});

describe('récurrentes', () => {
  const rent = tx({ type: 'expense', amount: 800, date: '2026-01-31', recurring: true, category: 'loyer' });

  it('apparaissent chaque mois à partir du mois de départ', () => {
    expect(transactionsForMonth([rent], '2025-12')).toHaveLength(0);
    expect(transactionsForMonth([rent], '2026-01')[0]?.id).toBe(rent.id);
    expect(transactionsForMonth([rent], '2026-06')).toHaveLength(1);
  });
  it('gardent le même jour, borné à la fin du mois', () => {
    expect(transactionsForMonth([rent], '2026-02')[0]?.date).toBe('2026-02-28');
    expect(transactionsForMonth([rent], '2026-03')[0]?.date).toBe('2026-03-31');
  });
  it('donnent un id distinct à chaque instance virtuelle', () => {
    expect(transactionsForMonth([rent], '2026-03')[0]?.id).toBe(`${rent.id}@2026-03`);
  });
  it('les ponctuelles restent dans leur mois', () => {
    const one = tx({ type: 'expense', amount: 10, date: '2026-02-10' });
    expect(transactionsForMonth([one], '2026-02')).toHaveLength(1);
    expect(transactionsForMonth([one], '2026-03')).toHaveLength(0);
  });
});

describe('récap du mois', () => {
  const txs = [
    tx({ type: 'income', amount: 2800, date: '2026-01-01', recurring: true, category: 'salaire' }),
    tx({ type: 'expense', amount: 800, date: '2026-01-05', recurring: true, category: 'loyer' }),
    tx({ type: 'expense', amount: 120.5, date: '2026-03-12', category: 'supermarche' }),
    tx({ type: 'saving', amount: 300, date: '2026-03-15', category: 'epargne', targetAccountId: 'a1' }),
  ];

  it('calcule revenus, dépenses, épargne, résultat et reste à vivre', () => {
    const s = monthSummary(txs, '2026-03');
    expect(s.income).toBe(2800);
    expect(s.expenses).toBe(920.5);
    expect(s.savings).toBe(300);
    expect(s.result).toBe(1879.5);
    expect(s.remaining).toBe(1579.5);
    expect(s.savingsRate).toBeCloseTo(1879.5 / 2800);
    expect(s.budgetUsed).toBeCloseTo(1220.5 / 2800);
    expect(s.budgetLevel).toBe('ok');
  });
  it('range chaque opération dans Revenus, Dépenses ou Épargne, comme le récap', () => {
    expect(flowOf(tx({ type: 'income', amount: 10, date: '2026-03-01', category: 'salaire' }))).toBe('income');
    expect(flowOf(tx({ type: 'income', amount: 10, date: '2026-03-01', category: 'remboursement' }))).toBe('expense');
    expect(flowOf(tx({ type: 'expense', amount: 10, date: '2026-03-01' }))).toBe('expense');
    expect(flowOf(tx({ type: 'saving', amount: 10, date: '2026-03-01' }))).toBe('saving');
    expect(flowOf(tx({ type: 'withdrawal', amount: 10, date: '2026-03-01' }))).toBe('saving');
  });
  it('mois sans opération : tout à zéro, taux « — »', () => {
    const s = monthSummary([], '2026-03');
    expect(s).toMatchObject({ income: 0, expenses: 0, remaining: 0, savingsRate: null, budgetUsed: 0 });
  });
  it('sans revenu mais avec dépenses : budget consommé à 100 %', () => {
    const s = monthSummary([tx({ type: 'expense', amount: 50, date: '2026-03-01' })], '2026-03');
    expect(s.savingsRate).toBeNull();
    expect(s.budgetUsed).toBe(1);
    expect(s.budgetLevel).toBe('over');
  });
  it('borne le budget consommé à 100 %', () => {
    const s = monthSummary(
      [tx({ type: 'income', amount: 100, date: '2026-03-01' }), tx({ type: 'expense', amount: 500, date: '2026-03-02' })],
      '2026-03',
    );
    expect(s.budgetUsed).toBe(1);
  });
  it('seuils de couleur : < 60 % vert, < 85 % orange, sinon rouge', () => {
    expect(budgetLevel(0.59)).toBe('ok');
    expect(budgetLevel(0.6)).toBe('warn');
    expect(budgetLevel(0.849)).toBe('warn');
    expect(budgetLevel(0.85)).toBe('over');
  });
});

describe('où part l’argent', () => {
  const families = [
    { id: 'alim', label: 'Alimentation', categories: [{ id: 'supermarche', label: 'Supermarché' }, { id: 'restaurants', label: 'Restaurants' }] },
    { id: 'logement', label: 'Logement', categories: [{ id: 'loyer', label: 'Loyer' }] },
    { id: 'travail', label: 'Travail', categories: [{ id: 'frais', label: 'Notes de frais' }] },
  ];
  it('trie les familles et calcule la part des revenus', () => {
    const txs = [
      tx({ type: 'income', amount: 2000, date: '2026-03-01' }),
      tx({ type: 'expense', amount: 800, date: '2026-03-02', category: 'loyer' }),
      tx({ type: 'expense', amount: 100, date: '2026-03-03', category: 'supermarche' }),
      tx({ type: 'expense', amount: 50, date: '2026-03-04', category: 'restaurants' }),
    ];
    const r = spendingByFamily(txs, '2026-03', families);
    expect(r.map((f) => f.id)).toEqual(['logement', 'alim']);
    expect(r[0]?.share).toBe(0.4);
    expect(r[1]?.amount).toBe(150);
    expect(r[1]?.categories.map((c) => c.id)).toEqual(['supermarche', 'restaurants']);
  });
  it('sans revenu, utilise les dépenses comme base', () => {
    const txs = [
      tx({ type: 'expense', amount: 75, date: '2026-03-02', category: 'loyer' }),
      tx({ type: 'expense', amount: 25, date: '2026-03-03', category: 'supermarche' }),
    ];
    const r = spendingByFamily(txs, '2026-03', families);
    expect(r[0]?.share).toBe(0.75);
  });
});

describe('compte courant', () => {
  const txs = [
    tx({ type: 'income', amount: 2000, date: '2026-01-01', recurring: true }),
    tx({ type: 'expense', amount: 500, date: '2026-01-05', recurring: true }),
    tx({ type: 'saving', amount: 200, date: '2026-02-10' }),
    tx({ type: 'expense', amount: 99.99, date: '2026-05-01' }),
  ];
  it('compte les récurrentes une fois par mois jusqu’au mois courant', () => {
    // 3 mois × (2000 − 500) − 200 = 4300 ; la dépense de mai n'est pas encore comptée
    expect(checkingBalance(1000, txs, '2026-03')).toBe(5300);
  });
  it('recaler le solde fait afficher exactement la valeur saisie', () => {
    const start = recalibrateStartBalance(1234.56, txs, '2026-03');
    expect(checkingBalance(start, txs, '2026-03')).toBe(1234.56);
  });
});

describe('comptes et bourse', () => {
  const pea: Account = {
    id: 'pea', name: 'PEA', icon: 'trending-up', kind: 'invest', owner: 'me', cash: 100,
    holdings: [
      { id: 'h1', name: 'ETF World', quantity: 10, costPrice: 80, price: 100 },
      { id: 'h2', name: 'Action', quantity: 2, costPrice: 50, price: 40 },
    ],
  };
  const livret: Account = { id: 'la', name: 'Livret A', icon: 'piggy-bank', kind: 'precaution', owner: 'me', value: 6000 };

  it('valeur et plus-value d’un compte à lignes', () => {
    expect(accountValue(pea)).toBe(1180);
    expect(accountGain(pea)).toBe(180);
    expect(accountGainPct(pea)).toBeCloseTo(180 / 900);
    expect(holdingGainPct(pea.holdings![1]!)).toBeCloseTo(-0.2);
  });
  it('vendre une ligne la retire et crédite les liquidités', () => {
    const after = sellHolding(pea, 'h1');
    expect(after.holdings).toHaveLength(1);
    expect(after.cash).toBe(1100);
    expect(accountValue(after)).toBe(accountValue(pea));
  });
  it('un virement d’épargne puis son annulation reviennent au point de départ', () => {
    expect(creditAccount(livret, 300).value).toBe(6300);
    expect(creditAccount(creditAccount(livret, 300), -300).value).toBe(6000);
    expect(creditAccount(pea, 50).cash).toBe(150);
  });
  it('jamais de virement vers un compte du partenaire', () => {
    expect(canReceiveSaving({ ...livret, owner: 'partner' })).toBe(false);
    expect(canReceiveSaving({ ...livret, owner: 'joint' })).toBe(true);
  });
});

describe('patrimoine net', () => {
  const accounts: Account[] = [
    { id: 'a', name: 'Livret A', icon: '', kind: 'precaution', owner: 'me', value: 6000 },
    { id: 'j', name: 'Joint', icon: '', kind: 'precaution', owner: 'joint', value: 2400 },
    { id: 'p', name: 'Livret partenaire', icon: '', kind: 'precaution', owner: 'partner', value: 3200 },
    { id: 'c', name: 'Crypto', icon: '', kind: 'invest', owner: 'me', cash: 0, holdings: [{ id: 'h', name: 'BTC', quantity: 0.01, costPrice: 50000, price: 60000 }] },
  ];
  it('vue Moi : joint à 50 %, partenaire exclu', () => {
    expect(ownerShare('joint', 'me')).toBe(0.5);
    const w = netWorth(accounts, 1500, 'me');
    expect(w.precaution).toBe(7200);
    expect(w.invest).toBe(600);
    expect(w.total).toBe(9300);
    expect(w.marketGain).toBe(100);
  });
  it('vue Couple : tout à 100 %', () => {
    expect(netWorth(accounts, 1500, 'couple').total).toBe(6000 + 2400 + 3200 + 600 + 1500);
  });
});

import { recentCategories } from './recents';

describe('catégories récentes', () => {
  it('renvoie les dernières catégories distinctes', () => {
    const txs = [
      tx({ type: 'expense', amount: 1, date: '2026-03-01', category: 'a' }),
      tx({ type: 'expense', amount: 1, date: '2026-03-04', category: 'b' }),
      tx({ type: 'expense', amount: 1, date: '2026-03-03', category: 'a' }),
      tx({ type: 'income', amount: 1, date: '2026-03-05', category: 'salaire' }),
    ];
    expect(recentCategories(txs, 'expense')).toEqual(['b', 'a']);
  });
});

import { checkingEffectsUntil, recalibrateStartBalanceAt } from './checking';

describe('retraits d’épargne et remboursements', () => {
  const txs = [
    tx({ type: 'income', amount: 2000, date: '2026-11-01', category: 'salaire' }),
    tx({ type: 'expense', amount: 100, date: '2026-11-03', category: 'restaurants' }),
    tx({ type: 'income', amount: 40, date: '2026-11-04', category: 'remboursement' }),
    tx({ type: 'saving', amount: 300, date: '2026-11-05' }),
    tx({ type: 'withdrawal', amount: 50, date: '2026-11-06' }),
  ];
  it('un remboursement réduit les dépenses au lieu d’augmenter les revenus', () => {
    const s = monthSummary(txs, '2026-11');
    expect(s.income).toBe(2000);
    expect(s.expenses).toBe(60);
  });
  it('un retrait d’épargne réduit l’épargne nette', () => {
    const s = monthSummary(txs, '2026-11');
    expect(s.savings).toBe(250);
    expect(s.remaining).toBe(1690);
  });
  it('le compte courant reçoit les retraits d’épargne', () => {
    expect(checkingBalance(0, txs, '2026-11')).toBe(2000 - 100 + 40 - 300 + 50);
  });
  it('effets jusqu’à une date précise, récurrentes comprises', () => {
    const rent = tx({ type: 'expense', amount: 500, date: '2026-09-15', recurring: true });
    const list = [...txs, rent];
    // loyers de sept., oct. ; celui de nov. (15) tombe après le 06/11
    expect(checkingEffectsUntil(list, '2026-11-06')).toBe(1690 - 1000);
    const start = recalibrateStartBalanceAt(42.92, list, '2026-11-06');
    expect(sum([start, checkingEffectsUntil(list, '2026-11-06')])).toBe(42.92);
  });
});
