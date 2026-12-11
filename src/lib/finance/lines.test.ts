import { describe, expect, it } from 'vitest';
import { closeOn, lineStats, portfolioLines, portfolioSeries, syncLines } from './lines';
import type { Account, Holding } from './types';

const etf: Holding = { id: 'h1', name: 'ETF Monde', opLabel: 'IS.MSCI WORLD ETF', quantity: 1, costPrice: 100, price: 110, ticker: 'WLD.PA' };
const pea = (holdings: Holding[]): Account => ({
  id: 'pea',
  name: 'PEA',
  kind: 'invest',
  icon: 'pea',
  holdings,
  cash: 0,
  history: [
    { id: '1', date: '2026-10-01', kind: 'buy', amount: 200, label: 'IS.MSCI WORLD ETF' },
    { id: '2', date: '2026-11-01', kind: 'buy', amount: 300, label: 'IS.MSCI WORLD ETF' }, // un dimanche
    { id: '3', date: '2026-11-01', kind: 'fee', amount: 1.5, label: 'Frais IS.MSCI WORLD ETF' },
    { id: '4', date: '2026-11-05', kind: 'buy', amount: 50, label: 'AUTRE TITRE' },
  ],
}) as Account;
const closes = { '2026-10-01': 100, '2026-10-30': 120 };

describe('lignes de PEA', () => {
  it('prend le dernier cours connu avant un jour sans cotation', () => {
    expect(closeOn(closes, '2026-11-01')).toBe(120);
    expect(closeOn(closes, '2026-09-01')).toBeUndefined();
  });

  it('additionne les achats et frais de la ligne, estime les parts au cours de chaque achat', () => {
    const s = lineStats(pea([etf]), etf, closes);
    expect(s.invested).toBe(501.5);
    expect(s.buys.map((b) => b.date)).toEqual(['2026-11-01', '2026-10-01']);
    expect(s.estimatedUnits).toBeCloseTo(2 + 2.5);
  });

  it('sans cours pour un achat, pas d’estimation des parts', () => {
    expect(lineStats(pea([etf]), etf, { '2026-10-01': 100 }).estimatedUnits).toBeNull();
  });

  it('met à jour parts et prix moyen (frais compris), sauf parts saisies à la main', () => {
    const synced = syncLines(pea([etf]), { 'WLD.PA': closes }).holdings![0]!;
    expect(synced.quantity).toBe(4.5);
    expect(synced.costPrice).toBeCloseTo(501.5 / 4.5, 3);
    const s = lineStats(pea([synced]), synced, closes);
    expect(s.cost).toBe(501.5);
    expect(s.value).toBe(495);
    expect(s.gain).toBe(-6.5);

    const manual = { ...etf, quantity: 5, manualQuantity: true };
    const kept = syncLines(pea([manual]), { 'WLD.PA': closes }).holdings![0]!;
    expect(kept.quantity).toBe(5);
    expect(kept.costPrice).toBeCloseTo(100.3, 3);
  });

  it('ne change rien à une ligne sans achat dans les relevés', () => {
    const solo: Holding = { id: 'h2', name: 'Bitcoin', quantity: 0.01, costPrice: 50000, price: 80000 };
    const a = pea([solo]);
    expect(syncLines(a, {})).toBe(a);
    expect(lineStats(a, solo).cost).toBe(500);
  });

  it('additionne investi et plus-value de toutes les lignes', () => {
    const synced = syncLines(pea([etf]), { 'WLD.PA': closes });
    const solo: Holding = { id: 'h2', name: 'Bitcoin', quantity: 0.01, costPrice: 50000, price: 80000 };
    const both = { ...synced, holdings: [...synced.holdings!, solo] };
    expect(portfolioLines(both)).toEqual({ cost: 1001.5, value: 1295, gain: 293.5 });
  });

  it('trace la valeur jour par jour depuis le premier achat, face à l’investi', () => {
    const a = pea([etf]);
    const { points, lines } = portfolioSeries(a, { 'WLD.PA': { '2026-09-30': 90, ...closes, '2026-11-02': 130 } });
    expect(lines).toEqual(['ETF Monde']);
    expect(points).toEqual([
      { date: '2026-10-01', value: 200, invested: 200 },
      { date: '2026-10-30', value: 240, invested: 200 },
      { date: '2026-11-02', value: 585, invested: 501.5 },
    ]);
    expect(portfolioSeries(a, {}).points).toEqual([]);
    // Cours actuel (110 €) en dernier point.
    expect(portfolioSeries(a, { 'WLD.PA': closes }, '2026-12-11').points.at(-1)).toEqual({ date: '2026-12-11', value: 495, invested: 501.5 });
  });
});
