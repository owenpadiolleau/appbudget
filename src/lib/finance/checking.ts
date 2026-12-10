import { monthOf, monthsInclusive } from './months';
import { sum } from './money';
import type { Month, Transaction } from './types';

const effect = (t: Transaction): number => (t.type === 'income' ? t.amount : -t.amount);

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

