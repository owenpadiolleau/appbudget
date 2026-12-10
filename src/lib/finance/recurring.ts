import { addMonths, daysInMonth, monthOf } from './months';
import type { Month, Transaction } from './types';

/**
 * Opérations visibles dans un mois donné.
 * Une récurrente est stockée une seule fois avec sa date de départ, et apparaît
 * (instance virtuelle, même jour du mois, borné à la fin du mois) dans chaque mois
 * ≥ son mois de départ.
 * `countsNextMonth` : l'opération (ou chacune de ses instances) compte dans le mois qui suit sa date.
 */
export function transactionsForMonth(txs: readonly Transaction[], budgetMonth: Month): Transaction[] {
  const result: Transaction[] = [];
  for (const tx of txs) {
    // Un salaire « du mois suivant » reçu en octobre est compté dans le budget de novembre.
    const month = tx.countsNextMonth ? addMonths(budgetMonth, -1) : budgetMonth;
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
