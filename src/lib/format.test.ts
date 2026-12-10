import { describe, expect, it } from 'vitest';
import { formatEUR, formatEURRound, formatPct, formatSigned } from './format';

// Intl utilise des espaces insécables : on les normalise pour comparer.
const plain = (s: string) => s.replace(/[  ]/g, ' ');

describe('formatage fr-FR', () => {
  it('montants', () => {
    expect(plain(formatEUR(1234.56))).toBe('1 234,56 €');
    expect(plain(formatEURRound(18920.4))).toBe('18 920 €');
    expect(plain(formatSigned(-38.5))).toBe('−38,50 €');
    expect(plain(formatSigned(612))).toBe('+612,00 €');
  });
  it('pourcentages', () => {
    expect(plain(formatPct(0.084))).toBe('8,4 %');
    expect(formatPct(null)).toBe('—');
  });
});
