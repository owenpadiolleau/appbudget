import { toCents, transactionsForMonth, monthsInclusive, monthOf, addMonths, checkingEffect, type Transaction, type TxType } from '../finance';
import { categorize, directionOf, displayName, merchantKey, similarKey, type CategorizeContext, type Suggestion } from './categorize';
import type { Direction, ParsedStatement, RawOp, Rule } from './types';

export interface ImportItem {
  /** Identifiant stable de l'opération (sert aussi d'importId). */
  id: string;
  op: RawOp;
  key: string;
  direction: Direction;
  name: string;
  suggestion: Suggestion;
  /** exact : déjà importée ; probable : ressemble à une opération saisie à la main. */
  duplicate?: 'exact' | 'probable';
  include: boolean;
}

/** Une question posée pour un groupe d'opérations au même libellé. */
export interface ImportQuestion {
  id: string;
  key: string;
  direction: Direction;
  kind: 'category' | 'target';
  name: string;
  itemIds: string[];
  total: number;
}

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/** Opérations existantes sur la période (récurrentes comprises), pour repérer les doublons. */
function existingAround(txs: readonly Transaction[], ops: readonly RawOp[]): Transaction[] {
  if (ops.length === 0) return [];
  const dates = ops.map((o) => o.date).sort();
  const first = monthOf(dates[0]!);
  const count = monthsInclusive(first, monthOf(dates.at(-1)!));
  const months = Array.from({ length: count }, (_, i) => addMonths(first, i));
  return months.flatMap((m) => transactionsForMonth(txs, m));
}

/** Prépare la revue d'un relevé de compte courant : classement proposé et doublons. */
export function planImport(statement: ParsedStatement, existing: readonly Transaction[], ctx: CategorizeContext): ImportItem[] {
  const seen = new Map<string, number>();
  const importIds = new Set(existing.map((t) => t.importId).filter(Boolean));
  const manual = existingAround(existing, statement.ops).filter((t) => !t.importId);
  const matched = new Set<string>();

  return statement.ops.map((op) => {
    const key = merchantKey(op.label);
    const base = `${op.date}|${toCents(op.amount)}|${key}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = `${base}|${n}`;
    const item: ImportItem = {
      id,
      op,
      key,
      direction: directionOf(op.amount),
      name: displayName(op.label),
      suggestion: categorize(op, ctx),
      include: true,
    };
    if (importIds.has(id)) return { ...item, duplicate: 'exact', include: false };
    const twin = manual.find(
      (t) => !matched.has(t.id) && toCents(checkingEffect(t)) === toCents(op.amount) && daysBetween(t.date, op.date) <= 3,
    );
    if (twin) {
      matched.add(twin.id);
      return { ...item, duplicate: 'probable', include: false };
    }
    if (item.suggestion.ignore) return { ...item, include: false };
    return item;
  });
}

/** Groupe les opérations à confirmer : une seule question par libellé (et par sens). */
export function questionsFor(items: readonly ImportItem[]): ImportQuestion[] {
  const groups = new Map<string, ImportQuestion>();
  for (const it of items) {
    if (it.duplicate === 'exact' || it.suggestion.confidence !== 'ask' || !it.suggestion.question) continue;
    const id = `${it.direction}|${it.suggestion.question}|${it.key}`;
    // Libellé coupé différemment selon le mois : même question.
    const g = groups.get(id) ?? [...groups.values()].find((q) => q.direction === it.direction && q.kind === it.suggestion.question && similarKey(q.key, it.key));
    if (g) {
      g.itemIds.push(it.id);
      g.total += Math.abs(it.op.amount);
    } else {
      groups.set(id, {
        id,
        key: it.key,
        direction: it.direction,
        kind: it.suggestion.question,
        name: it.name,
        itemIds: [it.id],
        total: Math.abs(it.op.amount),
      });
    }
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

export interface Answer {
  type: TxType;
  category: string;
  targetAccountId?: string;
  ignore?: boolean;
}

/** Applique une réponse à toutes les opérations d'une question. */
export function answerQuestion(items: readonly ImportItem[], q: ImportQuestion, answer: Answer): ImportItem[] {
  const ids = new Set(q.itemIds);
  return items.map((it) =>
    ids.has(it.id)
      ? {
          ...it,
          include: answer.ignore ? false : it.duplicate ? it.include : true,
          suggestion: { ...it.suggestion, ...answer, confidence: 'rule' as const, question: undefined },
        }
      : it,
  );
}

/** Règle à mémoriser à partir d'une réponse. */
export const ruleFrom = (q: ImportQuestion, answer: Answer): Rule => ({ key: q.key, direction: q.direction, ...answer });

/** Opérations à ajouter au budget. */
export function toTransactions(items: readonly ImportItem[], opts: { newId: () => string; moveBalances: boolean }): Transaction[] {
  return items
    .filter((it) => it.include && !it.suggestion.ignore && it.duplicate !== 'exact')
    .map((it) => {
      const s = it.suggestion;
      const tx: Transaction = {
        id: opts.newId(),
        type: s.type,
        name: it.name,
        category: s.type === 'saving' || s.type === 'withdrawal' ? 'epargne' : s.category,
        amount: Math.abs(it.op.amount),
        date: it.op.date,
        importId: it.id,
      };
      if (it.op.details.length || it.op.label) tx.note = it.op.label;
      if ((s.type === 'saving' || s.type === 'withdrawal') && s.targetAccountId) {
        tx.targetAccountId = s.targetAccountId;
        if (!opts.moveBalances) tx.skipBalance = true;
      }
      return tx;
    });
}
