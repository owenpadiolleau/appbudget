import { describe, expect, it } from 'vitest';
import { keypadValue, pressKey, type Key } from './keypad';

const type = (keys: Key[]) => keys.reduce(pressKey, '');

describe('clavier du montant', () => {
  it('tape un montant simple', () => {
    expect(type(['2', '4', ',', '9', '0'])).toBe('24,90');
    expect(keypadValue('24,90')).toBe(24.9);
  });
  it('limite à 2 décimales et une seule virgule', () => {
    expect(type(['1', ',', '2', '3', '4'])).toBe('1,23');
    expect(type(['1', ',', ',', '5'])).toBe('1,5');
  });
  it('virgule en premier donne « 0, »', () => {
    expect(type([',', '5'])).toBe('0,5');
  });
  it('pas de zéros en tête', () => {
    expect(type(['0', '0', '7'])).toBe('7');
  });
  it('retour arrière', () => {
    expect(type(['1', '2', 'back'])).toBe('1');
    expect(type(['back'])).toBe('');
    expect(keypadValue('')).toBe(0);
  });
  it('limite la taille', () => {
    expect(type(['9', '9', '9', '9', '9', '9', '9', '9'])).toBe('9999999');
  });
});
