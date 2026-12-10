/** Majuscules, sans accents, ponctuation remplacée par des espaces. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

const AMOUNT_RE = /^([+\-−]?)\s?(\d{1,3}(?:[   .]\d{3})*|\d+)(?:[,.](\d{1,2}))?\s?(?:€|EUR)?$/;

/** « 1 373,44 », « -25,31 », « 1373.44 » → nombre ; sinon null. Exige des décimales si `strict`. */
export function parseAmountText(raw: string, strict = true): number | null {
  const s = raw.trim();
  const m = AMOUNT_RE.exec(s);
  if (!m) return null;
  const [, sign, intPart = '', dec] = m;
  if (strict && dec === undefined) return null;
  // « 1.234 » sans décimales : séparateur de milliers ; « 12.50 » : décimales.
  const int = Number(intPart.replace(/[   .]/g, ''));
  const cents = dec === undefined ? 0 : Number(dec.padEnd(2, '0'));
  const value = int + cents / 100;
  return sign === '-' || sign === '−' ? -value : value;
}

export const isAmountText = (s: string): boolean => parseAmountText(s) !== null;

const MONTHS: Record<string, number> = {
  JANVIER: 1, FEVRIER: 2, MARS: 3, AVRIL: 4, MAI: 5, JUIN: 6,
  JUILLET: 7, AOUT: 8, SEPTEMBRE: 9, OCTOBRE: 10, NOVEMBRE: 11, DECEMBRE: 12,
};

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Toutes les dates complètes trouvées dans un texte (« 26.11.2026 », « 26/11/26 », « 26 Novembre 2026 »). */
export function findFullDates(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/g)) {
    const y = Number(m[3]!.length === 2 ? `20${m[3]}` : m[3]);
    const mo = Number(m[2]);
    const d = Number(m[1]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) out.push(iso(y, mo, d));
  }
  for (const m of normalize(text).matchAll(/\b(\d{1,2}) ([A-Z]+) (\d{4})\b/g)) {
    const mo = MONTHS[m[2]!];
    if (mo) out.push(iso(Number(m[3]), mo, Number(m[1])));
  }
  return out;
}

/** Date courte du relevé (« 27.10 », « 27/10/2026 ») → ISO, l'année étant déduite de la date d'arrêté. */
export function parseShortDate(token: string, closingDate: string | undefined): string | null {
  const m = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}|\d{2}))?$/.exec(token.trim());
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  if (m[3]) return iso(Number(m[3].length === 2 ? `20${m[3]}` : m[3]), mo, d);
  const ref = closingDate ?? new Date().toISOString().slice(0, 10);
  const refYear = Number(ref.slice(0, 4));
  const refMonth = Number(ref.slice(5, 7));
  // Un relevé arrêté en janvier peut contenir des opérations de décembre de l'année d'avant.
  return iso(mo > refMonth ? refYear - 1 : refYear, mo, d);
}
