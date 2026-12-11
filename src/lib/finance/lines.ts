import { lineKey } from './accountHistory';
import { holdingValue } from './accounts';
import { round2, sum } from './money';
import type { Account, AccountOp, Holding } from './types';

/** Cours de clôture d'un titre par jour (« 2026-12-01 » → 104,32). */
export type Closes = Readonly<Record<string, number>>;

export interface LineBuy {
  date: string;
  /** Montant de l'achat (> 0), ou d'une vente (< 0), frais compris. */
  amount: number;
  /** Cours du jour de l'opération, s'il est connu. */
  price?: number;
  /** Parts achetées (ou vendues), estimées : montant ÷ cours du jour. */
  units?: number;
}

export interface LineStats {
  /** Achats − ventes + frais, d'après les relevés (0 si la ligne n'est reliée à aucun achat). */
  invested: number;
  /** Achats et ventes, du plus récent au plus ancien. */
  buys: LineBuy[];
  /** Parts estimées depuis les achats, `null` si un cours manque. */
  estimatedUnits: number | null;
  /** Prix de revient total : ce qui a été investi (relevés), sinon parts × prix d'achat saisi. */
  cost: number;
  /** Prix d'achat moyen par part. */
  avgCost: number;
  value: number;
  gain: number;
  gainPct: number | null;
}

/** Mouvements des relevés (achats, ventes, frais) qui concernent cette ligne. */
export function lineOps(account: Account, holding: Pick<Holding, 'name' | 'opLabel'>): AccountOp[] {
  const key = lineKey(holding.opLabel ?? holding.name);
  return (account.history ?? []).filter((o) => (o.kind === 'buy' || o.kind === 'sell' || o.kind === 'fee') && lineKey(o.label) === key);
}

/** Cours d'un jour, ou du dernier jour de cotation avant (week-end, jour férié, décalage du relevé). */
export function closeOn(closes: Closes, date: string): number | undefined {
  const d = new Date(`${date}T12:00:00Z`);
  for (let i = 0; i < 7; i++) {
    const p = closes[d.toISOString().slice(0, 10)];
    if (p !== undefined && p > 0) return p;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return undefined;
}

/** Bilan d'une ligne : investi, parts estimées, prix moyen, plus-value. */
export function lineStats(account: Account, holding: Holding, closes: Closes = {}): LineStats {
  const ops = lineOps(account, holding);
  const buys: LineBuy[] = ops
    .filter((o) => o.kind !== 'fee')
    .map((o) => {
      const amount = o.kind === 'sell' ? -o.amount : o.amount;
      const price = closeOn(closes, o.date);
      return price ? { date: o.date, amount, price, units: amount / price } : { date: o.date, amount };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  const invested = sum(ops.map((o) => (o.kind === 'sell' ? -o.amount : o.amount)));
  const estimatedUnits = buys.length > 0 && buys.every((b) => b.units !== undefined) ? buys.reduce((a, b) => a + (b.units ?? 0), 0) : null;
  const value = holdingValue(holding);
  const cost = invested > 0 ? invested : round2(holding.quantity * holding.costPrice);
  const avgCost = holding.quantity > 0 ? cost / holding.quantity : holding.costPrice;
  const gain = sum([value, -cost]);
  return { invested, buys, estimatedUnits, cost, avgCost, value, gain, gainPct: cost > 0 ? gain / cost : null };
}

const roundUnits = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * Met les lignes reliées aux relevés à jour : parts estimées (sauf saisies à la main) et prix d'achat moyen
 * (investi ÷ parts, frais compris). Renvoie le même compte si rien ne change.
 */
export function syncLines(account: Account, closesBySymbol: Readonly<Record<string, Closes>>): Account {
  if (!account.holdings?.length) return account;
  let changed = false;
  const holdings = account.holdings.map((h) => {
    const stats = lineStats(account, h, h.ticker ? closesBySymbol[h.ticker.toUpperCase()] : undefined);
    if (stats.invested <= 0) return h;
    const quantity = !h.manualQuantity && stats.estimatedUnits !== null && stats.estimatedUnits > 0 ? roundUnits(stats.estimatedUnits) : h.quantity;
    if (quantity <= 0) return h;
    const costPrice = Math.round((stats.invested / quantity) * 10_000) / 10_000;
    if (quantity === h.quantity && costPrice === h.costPrice) return h;
    changed = true;
    return { ...h, quantity, costPrice };
  });
  return changed ? { ...account, holdings } : account;
}

/** Total des lignes d'un compte : investi (prix de revient) et plus-value actuelle. */
export function portfolioLines(account: Account): { cost: number; value: number; gain: number } {
  const stats = (account.holdings ?? []).map((h) => lineStats(account, h));
  const cost = sum(stats.map((s) => s.cost));
  const value = sum(stats.map((s) => s.value));
  return { cost, value, gain: sum([value, -cost]) };
}
