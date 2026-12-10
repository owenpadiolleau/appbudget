/** « 1 234,56 » ou « 1234.56 » → 1234.56 ; texte vide ou invalide → null. */
export function parseAmount(input: string): number | null {
  const s = input.replace(/[\s  €]/g, '').replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d*$/.test(s) || s === '.' || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 1e8) / 1e8 : null;
}
