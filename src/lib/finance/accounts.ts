import { investedByLine } from './accountHistory';
import { sum } from './money';
import type { Account, Holding } from './types';

export const isPortfolio = (a: Account): boolean => a.holdings !== undefined;

export const holdingValue = (h: Holding): number => sum([h.quantity * h.price]);
export const holdingCost = (h: Holding): number => sum([h.quantity * h.costPrice]);
export const holdingGain = (h: Holding): number => sum([holdingValue(h), -holdingCost(h)]);
/** `null` si le PRU est nul. */
export const holdingGainPct = (h: Holding): number | null =>
  h.costPrice > 0 ? h.price / h.costPrice - 1 : null;

/**
 * Achats lus dans les relevés pour des titres pas (encore) suivis en ligne : comptés à leur prix d'achat,
 * sinon le compte ne vaudrait que ses liquidités alors que l'argent est placé.
 */
export function untrackedInvested(a: Account): number {
  const tracked = new Set((a.holdings ?? []).map((h) => h.name.trim().toLowerCase()));
  return sum(investedByLine(a).filter((l) => !tracked.has(l.name.trim().toLowerCase()) && l.invested > 0).map((l) => l.invested));
}

export function accountValue(a: Account): number {
  if (!isPortfolio(a)) return a.value ?? 0;
  return sum([a.cash ?? 0, ...(a.holdings ?? []).map(holdingValue), untrackedInvested(a)]);
}

export function accountGain(a: Account): number {
  return sum((a.holdings ?? []).map(holdingGain));
}

/** Plus-value / Σ(quantité × PRU), `null` si rien d'investi en lignes. */
export function accountGainPct(a: Account): number | null {
  const cost = sum((a.holdings ?? []).map(holdingCost));
  return cost > 0 ? accountGain(a) / cost : null;
}

/** Crédite (montant > 0) ou débite (montant < 0) un compte : liquidités si compte à lignes, sinon valeur. */
export function creditAccount(a: Account, amount: number): Account {
  if (isPortfolio(a)) return { ...a, cash: sum([a.cash ?? 0, amount]) };
  return { ...a, value: sum([a.value ?? 0, amount]) };
}

/** Vendre une ligne : elle disparaît et quantité × cours rejoint les liquidités. */
export function sellHolding(a: Account, holdingId: string): Account {
  const h = a.holdings?.find((x) => x.id === holdingId);
  if (!h) return a;
  return {
    ...a,
    holdings: a.holdings?.filter((x) => x.id !== holdingId),
    cash: sum([a.cash ?? 0, holdingValue(h)]),
  };
}

/** Un virement d'épargne ne peut viser que mes comptes et les comptes joints. */
export const canReceiveSaving = (a: Account): boolean => a.owner !== 'partner';
