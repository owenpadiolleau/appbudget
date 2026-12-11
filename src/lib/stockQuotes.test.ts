import { describe, expect, it } from 'vitest';
import { DAILY_QUOTES, parseHistory, parseQuotes, parseSearch, quotesLeft } from './stockQuotes';

describe('cours des actions et ETF', () => {
  it('lit un ou plusieurs cours, en ignorant les cours absents', () => {
    expect(parseQuotes({ code: 'DG.PA', close: 118.4 })).toEqual({ 'DG.PA': 118.4 });
    expect(parseQuotes([{ code: 'DG.PA', close: 118.4 }, { code: 'WPEA.PA', close: 'NA', previousClose: 5.61 }, { code: 'X.PA', close: 'NA' }])).toEqual({
      'DG.PA': 118.4,
      'WPEA.PA': 5.61,
    });
  });
  it('lit la recherche, titres en euros d’abord', () => {
    const found = parseSearch([
      { Code: 'VCISF', Exchange: 'US', Name: 'Vinci SA', Currency: 'USD' },
      { Code: 'DG', Exchange: 'PA', Name: 'Vinci SA', Currency: 'EUR', ISIN: 'FR0000125486', Type: 'Common Stock' },
    ]);
    expect(found.map((s) => s.symbol)).toEqual(['DG.PA', 'VCISF.US']);
    expect(parseSearch({ error: 'x' })).toEqual([]);
  });
  it('compte les cours utilisés par jour', () => {
    const store = (v: unknown) => ({ getItem: () => JSON.stringify(v) });
    const now = new Date('2026-12-10T12:00:00Z');
    expect(quotesLeft(now, store({ day: '2026-12-10', calls: 15 }))).toBe(5);
    expect(quotesLeft(now, store({ day: '2026-12-09', calls: 20 }))).toBe(DAILY_QUOTES);
    expect(quotesLeft(now, store(null))).toBe(DAILY_QUOTES);
  });

  it('lit l’historique des cours de clôture', () => {
    expect(
      parseHistory([
        { date: '2026-12-01', open: 1, close: 104.3 },
        { date: '2026-12-02', close: 0 },
        { foo: 1 },
      ]),
    ).toEqual({ '2026-12-01': 104.3 });
    expect(parseHistory({ error: 'x' })).toEqual({});
  });
});
