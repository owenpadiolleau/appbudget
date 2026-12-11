import { sum } from './money';
import { monthOf } from './months';
import type { Account, AccountOp, AccountOpKind, Month } from './types';

export type Flows = Record<AccountOpKind, number>;

const empty = (): Flows => ({ deposit: 0, withdrawal: 0, interest: 0, buy: 0, sell: 0, fee: 0, dividend: 0, other: 0 });

/** Totaux par nature de mouvement sur un mois (ou sur tout l'historique si `month` est omis). */
export function accountFlows(account: Account, month?: Month): Flows {
  const flows = empty();
  const groups = new Map<AccountOpKind, number[]>();
  for (const op of account.history ?? []) {
    if (month && monthOf(op.date) !== month) continue;
    groups.set(op.kind, [...(groups.get(op.kind) ?? []), op.amount]);
  }
  for (const [k, v] of groups) flows[k] = sum(v);
  return flows;
}

/** Solde net versé (versements − retraits) sur un mois. */
export const netDeposit = (f: Flows): number => sum([f.deposit, -f.withdrawal]);

export interface LineInvestment {
  name: string;
  /** Achats − ventes, frais compris. */
  invested: number;
  buys: number;
  lastDate: string;
}

/** Clé d'un titre dans les relevés : « Taxe TF Vinci » et « VINCI » désignent la même ligne. */
export const lineKey = (label: string): string =>
  label
    .toLowerCase()
    .replace(/^(taxe tf|ttf|frais)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Montant investi par ligne (titre), d'après les achats et ventes importés. */
export function investedByLine(account: Account): LineInvestment[] {
  const map = new Map<string, { invested: number[]; buys: number; lastDate: string; name: string }>();
  const keyOf = lineKey;
  for (const op of account.history ?? []) {
    if (op.kind !== 'buy' && op.kind !== 'sell' && op.kind !== 'fee') continue;
    const key = keyOf(op.label);
    if (!key) continue;
    const entry = map.get(key) ?? { invested: [], buys: 0, lastDate: op.date, name: op.kind === 'fee' ? op.label : op.label };
    entry.invested.push(op.kind === 'sell' ? -op.amount : op.amount);
    if (op.kind === 'buy') {
      entry.buys++;
      entry.name = op.label;
    }
    if (op.date > entry.lastDate) entry.lastDate = op.date;
    map.set(key, entry);
  }
  return [...map.values()]
    .filter((e) => e.buys > 0)
    .map((e) => ({ name: e.name, invested: sum(e.invested), buys: e.buys, lastDate: e.lastDate }))
    .sort((a, b) => b.invested - a.invested);
}

/** Mouvements groupés par mois, du plus récent au plus ancien. */
export function historyByMonth(account: Account): { month: Month; ops: AccountOp[] }[] {
  const sorted = [...(account.history ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const out: { month: Month; ops: AccountOp[] }[] = [];
  for (const op of sorted) {
    const m = monthOf(op.date);
    const last = out.at(-1);
    if (last && last.month === m) last.ops.push(op);
    else out.push({ month: m, ops: [op] });
  }
  return out;
}

/** Ajoute des mouvements à l'historique (sans doublon). */
export function addHistory(account: Account, ops: readonly AccountOp[]): Account {
  const known = new Set((account.history ?? []).map((o) => o.id));
  return { ...account, history: [...(account.history ?? []), ...ops.filter((o) => !known.has(o.id))] };
}
