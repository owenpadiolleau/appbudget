/**
 * Cours des actions et ETF (toutes places) via EODHD, avec la clé gratuite de l'utilisateur.
 * La clé reste sur l'appareil (jamais dans les sauvegardes ni dans le code). Cours différés de 15 à 20 min.
 * L'offre gratuite donne 20 cours par jour (chaque titre compte pour un) : l'app tient le compte elle-même.
 *
 * EODHD refuse les appels venant directement d'une app web (pas d'en-tête CORS) : on passe par un petit
 * relais Cloudflare (code dans relay/cours-worker.js) qui transmet la demande sans rien garder.
 */
const API = 'https://budget-cours.owen-padiolleau.workers.dev/api';
const KEY = 'quotes-key';
const USAGE = 'quotes-usage';
const LAST = 'quotes-last';
export const DAILY_QUOTES = 20;
/** Actualisation automatique au plus toutes les 2 heures. */
export const AUTO_EVERY_MS = 2 * 60 * 60_000;

export const getQuotesKey = (): string => localStorage.getItem(KEY) ?? '';
export function setQuotesKey(key: string): void {
  if (key.trim()) localStorage.setItem(KEY, key.trim());
  else localStorage.removeItem(KEY);
}

const today = (now: Date) => now.toISOString().slice(0, 10);

/** Cours encore disponibles aujourd'hui. */
export function quotesLeft(now = new Date(), storage: Pick<Storage, 'getItem'> = localStorage): number {
  try {
    const u = JSON.parse(storage.getItem(USAGE) ?? 'null') as { day: string; calls: number } | null;
    return u && u.day === today(now) ? Math.max(0, DAILY_QUOTES - u.calls) : DAILY_QUOTES;
  } catch {
    return DAILY_QUOTES;
  }
}

function spend(n: number, now = new Date()): void {
  const used = DAILY_QUOTES - quotesLeft(now);
  localStorage.setItem(USAGE, JSON.stringify({ day: today(now), calls: used + n }));
}

export const lastQuotesAt = (): number => Number(localStorage.getItem(LAST) ?? 0);

/** Lit la réponse « real-time » d'EODHD (un objet pour un titre, une liste pour plusieurs). */
export function parseQuotes(body: unknown): Record<string, number> {
  const list = Array.isArray(body) ? body : [body];
  const out: Record<string, number> = {};
  for (const q of list) {
    if (!q || typeof q !== 'object') continue;
    const { code, close, previousClose } = q as { code?: unknown; close?: unknown; previousClose?: unknown };
    const price = typeof close === 'number' ? close : typeof previousClose === 'number' ? previousClose : NaN;
    if (typeof code === 'string' && Number.isFinite(price) && price > 0) out[code.toUpperCase()] = price;
  }
  return out;
}

export interface Security {
  /** Symbole EODHD : « DG.PA ». */
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  isin?: string;
  type?: string;
}

/** Lit la réponse de recherche d'EODHD ; les titres en euros d'abord. */
export function parseSearch(body: unknown): Security[] {
  if (!Array.isArray(body)) return [];
  const out: Security[] = [];
  for (const r of body as Record<string, unknown>[]) {
    if (typeof r.Code !== 'string' || typeof r.Exchange !== 'string') continue;
    out.push({
      symbol: `${r.Code}.${r.Exchange}`.toUpperCase(),
      name: typeof r.Name === 'string' ? r.Name : r.Code,
      exchange: r.Exchange,
      currency: typeof r.Currency === 'string' ? r.Currency : '',
      isin: typeof r.ISIN === 'string' ? r.ISIN : undefined,
      type: typeof r.Type === 'string' ? r.Type : undefined,
    });
  }
  return out.sort((a, b) => Number(b.currency === 'EUR') - Number(a.currency === 'EUR'));
}

async function get(path: string, key: string, params: Record<string, string> = {}): Promise<unknown> {
  const q = new URLSearchParams({ ...params, api_token: key, fmt: 'json' });
  let res: Response;
  try {
    res = await fetch(`${API}/${path}?${q}`);
  } catch {
    throw new Error('Le service de cours ne répond pas (connexion, ou appel refusé depuis l’app).');
  }
  if (res.status === 401 || res.status === 403) throw new Error('Clé refusée : vérifie qu’elle est bien copiée.');
  if (res.status === 402 || res.status === 429) throw new Error('Quota du jour atteint chez EODHD.');
  if (!res.ok) throw new Error(`Cours indisponibles (${res.status}).`);
  return res.json();
}

/** Vérifie une clé avec un seul cours (Vinci) : compte pour un cours du jour. */
export async function testQuotesKey(key: string): Promise<number> {
  const prices = parseQuotes(await get('real-time/DG.PA', key));
  spend(1);
  const p = prices['DG.PA'];
  if (p === undefined) throw new Error('Réponse inattendue du service de cours.');
  return p;
}

/** Cherche un titre par nom, code ou ISIN (« Vinci », « CW8 », « FR0000125486 »). */
export async function searchSecurities(query: string, key: string): Promise<Security[]> {
  return parseSearch(await get(`search/${encodeURIComponent(query.trim())}`, key, { limit: '8' })).slice(0, 6);
}

export type QuotesResult = { prices: Record<string, number> } | { skipped: 'no-key' | 'recent' | 'quota' };

/** Actualise les cours si la clé et le quota le permettent (au plus toutes les 2 h, sauf demande explicite). */
export async function refreshQuotes(symbols: readonly string[], force = false): Promise<QuotesResult> {
  const key = getQuotesKey();
  if (!key || symbols.length === 0) return { skipped: 'no-key' };
  if (!force && Date.now() - lastQuotesAt() < AUTO_EVERY_MS) return { skipped: 'recent' };
  if (quotesLeft() < symbols.length) return { skipped: 'quota' };
  const [first, ...rest] = symbols;
  const body = await get(`real-time/${first}`, key, rest.length ? { s: rest.join(',') } : {});
  spend(symbols.length);
  localStorage.setItem(LAST, String(Date.now()));
  return { prices: parseQuotes(body) };
}

/** Lit la réponse « eod » d'EODHD : cours de clôture par jour. */
export function parseHistory(body: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!Array.isArray(body)) return out;
  for (const r of body as Record<string, unknown>[]) {
    if (typeof r.date === 'string' && typeof r.close === 'number' && r.close > 0) out[r.date] = r.close;
  }
  return out;
}

const HIST = 'quotes-hist-';

// Les courbes se redessinent quand un historique arrive.
let historyVersion = 0;
const historyListeners = new Set<() => void>();
export const getHistoryVersion = (): number => historyVersion;
export function subscribeHistory(listener: () => void): () => void {
  historyListeners.add(listener);
  return () => historyListeners.delete(listener);
}
function historyChanged(): void {
  historyVersion++;
  historyListeners.forEach((l) => l());
}
interface StoredHistory {
  day: string;
  closes: Record<string, number>;
}

/** Historique gardé sur l'appareil (cours de clôture de l'année écoulée). */
export function cachedHistory(symbol: string): Record<string, number> {
  try {
    return (JSON.parse(localStorage.getItem(HIST + symbol.toUpperCase()) ?? 'null') as StoredHistory | null)?.closes ?? {};
  } catch {
    return {};
  }
}

/**
 * Cours de clôture des 12 derniers mois (l'offre gratuite ne remonte pas plus loin), pour estimer les parts
 * achetées chaque mois et tracer les courbes. Un seul appel par titre et par jour.
 */
export async function refreshHistory(symbols: readonly string[], now = new Date()): Promise<Record<string, Record<string, number>>> {
  const key = getQuotesKey();
  const out: Record<string, Record<string, number>> = {};
  for (const raw of symbols) {
    const symbol = raw.toUpperCase();
    let stored: StoredHistory | null = null;
    try {
      stored = JSON.parse(localStorage.getItem(HIST + symbol) ?? 'null') as StoredHistory | null;
    } catch {
      stored = null;
    }
    out[symbol] = stored?.closes ?? {};
    if (!key || stored?.day === today(now) || quotesLeft(now) < 1) continue;
    const from = new Date(now);
    from.setUTCFullYear(from.getUTCFullYear() - 1);
    try {
      const closes = parseHistory(await get(`eod/${symbol}`, key, { from: from.toISOString().slice(0, 10), period: 'd' }));
      spend(1, now);
      out[symbol] = { ...out[symbol], ...closes };
      localStorage.setItem(HIST + symbol, JSON.stringify({ day: today(now), closes: out[symbol] } satisfies StoredHistory));
      historyChanged();
    } catch {
      // Hors ligne ou relais pas encore à jour : on garde l'historique connu.
    }
  }
  return out;
}
