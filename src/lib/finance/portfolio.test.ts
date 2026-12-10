import { describe, expect, it } from 'vitest';
import { assetKind, guessCoinId, liveCoinIds, liveTickers, portfolioSummary, withLivePrices, withTickerPrices } from './portfolio';
import type { Account, Transaction } from './types';

const pea: Account = {
  id: 'pea', name: 'PEA', icon: 'trending-up', kind: 'invest', owner: 'me', cash: 50,
  holdings: [
    { id: 'h1', name: 'IS.MSCI WLD SW.PEA UC.ETF EUR', quantity: 10, costPrice: 30, price: 33 },
    { id: 'h2', name: 'Vinci', quantity: 2, costPrice: 110, price: 120 },
  ],
  history: [
    { id: 'd1', date: '2026-01-05', kind: 'deposit', amount: 300, label: 'Versement' },
    { id: 'd2', date: '2026-02-05', kind: 'deposit', amount: 300, label: 'Versement' },
    { id: 'w1', date: '2026-03-05', kind: 'withdrawal', amount: 50, label: 'Retrait' },
  ],
};

describe('PEA et crypto', () => {
  it('devine la nature d’une ligne depuis son nom', () => {
    expect(assetKind({ name: 'IS.MSCI WLD SW.PEA UC.ETF EUR' })).toBe('etf');
    expect(assetKind({ name: 'Amundi MSCI World' })).toBe('etf');
    expect(assetKind({ name: 'Vinci' })).toBe('stock');
    expect(assetKind({ name: 'Bitcoin' })).toBe('crypto');
    expect(assetKind({ name: 'Vinci', asset: 'etf' })).toBe('etf');
    expect(guessCoinId('BTC (Ledger)')).toBe('bitcoin');
    expect(guessCoinId('Ethereum')).toBe('ethereum');
    expect(guessCoinId('Vinci')).toBeUndefined();
  });
  it('total versé d’après les relevés, valeur et vraie plus-value', () => {
    const s = portfolioSummary(pea);
    expect(s.holdingsValue).toBe(570);
    expect(s.value).toBe(620);
    expect(s.deposited).toBe(550);
    expect(s.gain).toBe(70);
    expect(s.gainPct).toBeCloseTo(70 / 550);
    expect(s.byKind.map((g) => [g.kind, g.value])).toEqual([['etf', 330], ['stock', 240]]);
  });
  it('ajoute ce qui a été versé avant le premier relevé', () => {
    expect(portfolioSummary({ ...pea, depositedBefore: 1000 }).deposited).toBe(1550);
  });
  it('sans relevé : les virements d’épargne du budget servent de versé', () => {
    const txs: Transaction[] = [
      { id: 't', type: 'saving', name: 'Virement PEA', category: 'epargne', amount: 400, date: '2026-01-02', targetAccountId: 'pea' },
    ];
    const s = portfolioSummary({ ...pea, history: [] }, txs);
    expect(s.deposited).toBe(400);
    expect(s.gain).toBe(220);
    expect(portfolioSummary({ ...pea, history: [] }).deposited).toBeNull();
  });
});

describe('cours en direct', () => {
  it('met à jour seulement les cryptos reçues', () => {
    const wallet: Account = {
      id: 'c', name: 'Crypto', icon: 'bitcoin', kind: 'invest', owner: 'me', cash: 0,
      holdings: [
        { id: 'b', name: 'Bitcoin', quantity: 0.01, costPrice: 50000, price: 60000, coinId: 'bitcoin' },
        { id: 'e', name: 'Ethereum', quantity: 1, costPrice: 2000, price: 2500, coinId: 'ethereum' },
      ],
    };
    const [after] = withLivePrices([wallet, pea], { bitcoin: 80000 }, '2026-12-10T23:00');
    expect(after!.holdings!.map((h) => [h.price, h.priceAt])).toEqual([[80000, '2026-12-10T23:00'], [2500, undefined]]);
    expect(liveCoinIds([wallet, pea])).toEqual(['bitcoin', 'ethereum']);
  });
});

describe('achats lus dans les relevés', () => {
  it('comptent dans la valeur au prix d’achat tant que la ligne n’est pas suivie', () => {
    const fromStatements: Account = {
      id: 'p', name: 'PEA', icon: 'trending-up', kind: 'invest', owner: 'me', cash: 2.2, holdings: [],
      history: [
        { id: 'd', date: '2026-11-02', kind: 'deposit', amount: 420, label: 'Versement' },
        { id: 'b1', date: '2026-11-02', kind: 'buy', amount: 306.11, label: 'IS.MSCI WLD' },
        { id: 'b2', date: '2026-11-04', kind: 'buy', amount: 110.48, label: 'Vinci' },
      ],
    };
    const s = portfolioSummary(fromStatements);
    expect(s.untracked).toBe(416.59);
    expect(s.value).toBe(418.79);
    // Une fois Vinci suivie avec son nombre de titres, elle compte à son cours.
    const tracked = { ...fromStatements, holdings: [{ id: 'v', name: 'Vinci', quantity: 1, costPrice: 110.48, price: 120 }] };
    expect(portfolioSummary(tracked).value).toBe(428.31);
  });
});

describe('cours des actions et ETF', () => {
  it('met à jour les lignes qui ont un symbole', () => {
    const withTickers: Account = { ...pea, holdings: pea.holdings!.map((h) => (h.id === 'h2' ? { ...h, ticker: 'dg.pa' } : h)) };
    expect(liveTickers([withTickers])).toEqual(['DG.PA']);
    const [after] = withTickerPrices([withTickers], { 'DG.PA': 130 }, '2026-12-10T15:00');
    expect(after!.holdings!.map((h) => h.price)).toEqual([33, 130]);
  });
});
