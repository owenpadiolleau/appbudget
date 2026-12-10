export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'back';

const MAX_INT_DIGITS = 7;

/** Saisie du montant au clavier intégré : virgule unique, 2 décimales max, pas de zéros inutiles. */
export function pressKey(current: string, key: Key): string {
  if (key === 'back') return current.slice(0, -1);
  const [int = '', dec] = current.split(',');
  if (key === ',') {
    if (dec !== undefined) return current;
    return (current === '' ? '0' : current) + ',';
  }
  if (dec !== undefined) return dec.length >= 2 ? current : current + key;
  if (int === '0') return key; // remplace le zéro initial
  if (int.length >= MAX_INT_DIGITS) return current;
  return current + key;
}

/** « 24,9 » → 24.9 ; chaîne vide → 0 */
export const keypadValue = (s: string): number => (s === '' ? 0 : Number(s.replace(',', '.')));
