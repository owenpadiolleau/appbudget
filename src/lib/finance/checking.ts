import { addMonths, monthOf, monthsInclusive } from './months';
import { transactionsForMonth } from './recurring';
import { sum } from './money';
import type { Month, Transaction } from './types';

/** Effet sur le compte courant : revenus et retraits d'épargne entrent, le reste sort. */
export const checkingEffect = (t: Transaction): number =>
  t.type === 'income' || t.type === 'withdrawal' ? t.amount : -t.amount;
const effect = checkingEffect;

/**
 * Somme des effets sur le compte courant jusqu'au mois `upTo` inclus.
 * Une récurrente compte une fois par mois, de son mois de départ à `upTo`.
 */
export function checkingEffects(txs: readonly Transaction[], upTo: Month): number {
  const parts: number[] = [];
  for (const t of txs) {
    const start = monthOf(t.date);
    if (t.recurring) {
      const n = monthsInclusive(start, upTo);
      for (let i = 0; i < n; i++) parts.push(effect(t));
    } else if (start <= upTo) {
      parts.push(effect(t));
    }
  }
  return sum(parts);
}

export function checkingBalance(startBalance: number, txs: readonly Transaction[], upTo: Month): number {
  return sum([startBalance, checkingEffects(txs, upTo)]);
}

/** « Recaler » le solde : renvoie le solde de départ qui fait afficher exactement `actual`. */
export function recalibrateStartBalance(actual: number, txs: readonly Transaction[], upTo: Month): number {
  return sum([actual, -checkingEffects(txs, upTo)]);
}


/**
 * Effets jusqu'à une date précise (incluse) : utile pour caler le solde sur celui d'un relevé.
 * Les récurrentes comptent pour chaque instance dont la date est passée.
 */
export function checkingEffectsUntil(txs: readonly Transaction[], isoDate: string): number {
  const parts: number[] = [];
  const endMonth = monthOf(isoDate);
  for (const t of txs) {
    if (!t.recurring) {
      if (t.date <= isoDate) parts.push(effect(t));
      continue;
    }
    for (let m = monthOf(t.date), i = 0; m <= endMonth && i < 1200; m = addMonths(m, 1), i++) {
      const inst = transactionsForMonth([{ ...t, countsNextMonth: false }], m)[0];
      if (inst && inst.date <= isoDate) parts.push(effect(t));
    }
  }
  return sum(parts);
}

/** Solde de départ qui donne exactement `actual` au soir du `isoDate`. */
export function recalibrateStartBalanceAt(actual: number, txs: readonly Transaction[], isoDate: string): number {
  return sum([actual, -checkingEffectsUntil(txs, isoDate)]);
}
