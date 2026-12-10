import { daysInMonth, monthOf } from './months';
import type { Month, Transaction } from './types';

/**
 * Opérations visibles dans un mois donné.
 * Une récurrente est stockée une seule fois avec sa date de départ, et apparaît
 * (instance virtuelle, même jour du mois, borné à la fin du mois) dans chaque mois
 * ≥ son mois de départ.
 */
export function transactionsForMonth(txs: readonly Transaction[], month: Month): Transaction[] {
  const result: Transaction[] = [];
  for (const tx of txs) {
    const start = monthOf(tx.date);
    if (!tx.recurring) {
      if (start === month) result.push(tx);
      continue;
    }
    if (month < start) continue;
    if (month === start) {
      result.push(tx);
      continue;
    }
    const day = Math.min(Number(tx.date.slice(8, 10)), daysInMonth(month));
    result.push({ ...tx, id: `${tx.id}@${month}`, date: `${month}-${String(day).padStart(2, '0')}` });
  }
  return result.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
