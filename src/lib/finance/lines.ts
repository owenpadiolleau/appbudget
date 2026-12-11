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

export interface SeriesPoint {
  date: string;
  /** Valeur des lignes ce jour-là (parts détenues × cours de clôture). */
  value: number;
  /** Argent investi dans ces lignes jusqu'à ce jour (achats − ventes + frais). */
  invested: number;
}

/**
 * Valeur jour par jour des lignes reliées aux relevés et dont on a l'historique des cours,
 * comparée à l'argent investi. Une ligne dont un achat n'a pas de cours connu est laissée de côté.
 */
export function portfolioSeries(
  account: Account,
  closesBySymbol: Readonly<Record<string, Closes>>,
  /** Jour du cours actuel : ajouté en dernier point s'il est plus récent que la dernière clôture. */
  today?: string,
): { points: SeriesPoint[]; lines: string[] } {
  const tracked = (account.holdings ?? []).flatMap((h) => {
    const closes = h.ticker ? closesBySymbol[h.ticker.toUpperCase()] : undefined;
    if (!closes) return [];
    const stats = lineStats(account, h, closes);
    if (stats.invested <= 0 || !stats.estimatedUnits) return [];
    // Parts saisies à la main : on garde le rythme des achats, mis à l'échelle du vrai nombre.
    const scale = h.manualQuantity ? h.quantity / stats.estimatedUnits : 1;
    const ops = lineOps(account, h).map((o) => ({ date: o.date, cash: o.kind === 'sell' ? -o.amount : o.amount }));
    return [{ name: h.name, closes, buys: stats.buys, scale, ops, price: h.price }];
  });
  if (tracked.length === 0) return { points: [], lines: [] };
  const start = tracked.map((t) => t.buys.at(-1)!.date).sort()[0]!;
  const days = [...new Set(tracked.flatMap((t) => Object.keys(t.closes)))].filter((d) => d >= start).sort();
  const points = days.map((date) => {
    const value = sum(
      tracked.map((t) => {
        const units = t.buys.filter((b) => b.date <= date).reduce((a, b) => a + (b.units ?? 0), 0) * t.scale;
        const price = closeOn(t.closes, date);
        return price ? units * price : 0;
      }),
    );
    const invested = sum(tracked.flatMap((t) => t.ops.filter((o) => o.date <= date).map((o) => o.cash)));
    return { date, value, invested };
  });
  const last = points.at(-1);
  if (today && last && today > last.date) {
    const value = sum(tracked.map((t) => t.buys.reduce((a, b) => a + (b.units ?? 0), 0) * t.scale * t.price));
    const invested = sum(tracked.flatMap((t) => t.ops.filter((o) => o.date <= today).map((o) => o.cash)));
    points.push({ date: today, value, invested });
  }
  return { points, lines: tracked.map((t) => t.name) };
}
