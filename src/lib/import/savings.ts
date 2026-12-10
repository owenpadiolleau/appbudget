import { toCents, type Account, type AccountOp, type AccountOpKind } from '../finance';
import { displayName } from './categorize';
import type { ParsedStatement, RawOp } from './types';
import { normalize } from './text';

/** Le relevé est-il celui d'un compte d'épargne / de placement (d'après son intitulé) ? */
export function looksLikeSavingsStatement(st: ParsedStatement): boolean {
  const label = normalize(st.accountLabel ?? '');
  return /LIVRET|\bPEA\b|\bLDD|\bLEP\b|EPARGNE|TITRES|ASSURANCE VIE|\bPEL\b|\bCEL\b|\bPER\b/.test(label);
}

/** Compte de l'app qui correspond au relevé : même numéro, sinon même nom (« Livret A », « PEA »). */
export function matchAccount(st: ParsedStatement, accounts: readonly Account[]): Account | undefined {
  const num = (st.accountNumber ?? '').replace(/\D/g, '');
  const byNumber = accounts.find((a) => {
    const n = (a.number ?? '').replace(/\D/g, '');
    return n.length >= 5 && num.length >= 5 && (n === num || n.endsWith(num) || num.endsWith(n));
  });
  if (byNumber) return byNumber;
  const label = normalize(st.accountLabel ?? '');
  if (!label) return undefined;
  const keys = ['LIVRET A', 'LDDS', 'LDD', 'LEP', 'PEA', 'PEL', 'CEL', 'ASSURANCE VIE', 'PER'];
  const key = keys.find((k) => ` ${label} `.includes(` ${k} `));
  if (!key) return undefined;
  const candidates = accounts.filter((a) => ` ${normalize(a.name)} `.includes(` ${key} `));
  return candidates.length === 1 ? candidates[0] : undefined;
}

/** Suggestion de nom pour créer le compte depuis le relevé. */
export function suggestedAccountName(st: ParsedStatement): string {
  const label = normalize(st.accountLabel ?? '');
  if (/\bPEA\b/.test(label)) return 'PEA';
  if (/LIVRET A/.test(label)) return 'Livret A';
  if (/LDD/.test(label)) return 'LDDS';
  if (/\bLEP\b/.test(label)) return 'LEP';
  return st.accountLabel ?? 'Épargne';
}

/** Type de relevé reconnu, pour l'annoncer à l'utilisateur. */
export type StatementKind = 'pea' | 'livret' | 'savings' | 'checking';
export function statementKind(st: ParsedStatement): StatementKind {
  const label = normalize(st.accountLabel ?? '');
  if (/\bPEA\b|TITRES/.test(label)) return 'pea';
  if (/LIVRET|\bLDD|\bLEP\b/.test(label)) return 'livret';
  if (looksLikeSavingsStatement(st)) return 'savings';
  return 'checking';
}

/** Compte d'épargne à créer depuis un relevé inconnu de l'app. */
export function accountFromStatement(st: ParsedStatement, id: string): Account {
  const portfolio = statementKind(st) === 'pea';
  const number = (st.accountNumber ?? '').replace(/\D/g, '');
  return {
    id,
    name: suggestedAccountName(st),
    icon: portfolio ? 'trending-up' : 'piggy-bank',
    kind: portfolio ? 'invest' : 'precaution',
    owner: 'me',
    ...(number ? { number } : {}),
    ...(portfolio ? { cash: 0, holdings: [] } : { value: 0 }),
  };
}

/** Nature d'un mouvement et libellé lisible (« Achat Vinci » → buy, « Vinci »). */
export function classifySavingsOp(op: RawOp): { kind: AccountOpKind; label: string } {
  const n = normalize(op.label);
  const credit = op.amount > 0;
  const rest = (re: RegExp) => op.label.replace(re, '').replace(/\s+/g, ' ').trim();
  if (/\b(TAXE|TTF|FRAIS|COMMISSION|COURTAGE|DROITS DE GARDE)\b/.test(n)) return { kind: 'fee', label: rest(/^(achat|vente)\s+/i) || 'Frais' };
  if (/\b(INTERETS?|INT CREDITEURS|REMUNERATION)\b/.test(n)) return { kind: 'interest', label: 'Intérêts' };
  if (/\b(DIVIDENDE|DIVIDENDES|COUPON|DIV)\b/.test(n)) return { kind: 'dividend', label: rest(/^(dividende?s?|coupon|div)\s+/i) || 'Dividende' };
  if (/^ACHAT\b|\bACHAT COMPTANT\b|\bSOUSCRIPTION\b/.test(n) && !credit) return { kind: 'buy', label: rest(/^(achat( comptant)?|souscription)\s+/i) };
  if (/^VENTE\b|\bRACHAT\b/.test(n) && credit) return { kind: 'sell', label: rest(/^(vente( comptant)?|rachat)\s+/i) };
  if (credit) return { kind: 'deposit', label: 'Versement' };
  return { kind: 'withdrawal', label: /VIR|VIREMENT|RETRAIT/.test(n) ? 'Retrait' : displayName(op.label) };
}

export interface SavingsImport {
  /** Mouvements nouveaux (les déjà importés sont écartés). */
  ops: AccountOp[];
  duplicates: number;
}

/** Prépare l'import d'un relevé d'épargne dans l'historique d'un compte. */
export function planSavingsImport(st: ParsedStatement, account: Account): SavingsImport {
  const known = new Set((account.history ?? []).map((o) => o.id));
  const seen = new Map<string, number>();
  const ops: AccountOp[] = [];
  let duplicates = 0;
  for (const op of st.ops) {
    const base = `${op.date}|${toCents(op.amount)}|${normalize(op.label)}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = `${base}|${n}`;
    if (known.has(id)) {
      duplicates++;
      continue;
    }
    const { kind, label } = classifySavingsOp(op);
    ops.push({ id, date: op.date, kind, amount: Math.abs(op.amount), label });
  }
  return { ops, duplicates };
}
