import { describe, expect, it } from 'vitest';
import { parseAmount } from './parse';

describe('lecture d’un montant saisi', () => {
  it('accepte le format français', () => {
    expect(parseAmount('1 234,56')).toBe(1234.56);
    expect(parseAmount('1234.5 €')).toBe(1234.5);
    expect(parseAmount('0,015')).toBe(0.015);
    expect(parseAmount('-50')).toBe(-50);
  });
  it('refuse le vide et le texte', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('1,2,3')).toBeNull();
  });
});
