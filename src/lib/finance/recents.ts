import type { Transaction, TxType } from './types';

/** Les `count` dernières catégories utilisées pour un type d'opération, de la plus récente à la plus ancienne. */
export function recentCategories(txs: readonly Transaction[], type: TxType, count = 4): string[] {
  const sorted = txs.filter((t) => t.type === type).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const seen: string[] = [];
  for (const t of sorted) {
    if (!seen.includes(t.category)) seen.push(t.category);
    if (seen.length === count) break;
  }
  return seen;
}
