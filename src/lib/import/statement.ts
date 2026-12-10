import { sum } from '../finance';
import type { Line, ParsedStatement, RawOp, Segment, StatementCheck } from './types';
import { findFullDates, normalize, parseAmountText, parseShortDate } from './text';

/**
 * Lecteur générique de relevé bancaire mis en page (PDF) : une opération par ligne,
 * « date [date valeur] libellé … montant », montant placé dans une colonne Débit ou Crédit.
 * Fonctionne sur les relevés Crédit Agricole et sur la plupart des banques françaises.
 */

const DATE_TOKEN = /^\d{1,2}[./-]\d{1,2}(?:[./-](?:\d{4}|\d{2}))?$/;
const AMOUNT_AT_END = /([+\-−]\s?)?(\d{1,3}(?:[   .]\d{3})*|\d+),(\d{2})\s?(?:€|EUR)?$/;

interface Columns {
  debit?: number;
  credit?: number;
  balance?: number;
}

const center = (s: Segment) => (s.x + s.x2) / 2;
const lineText = (l: Line) => l.segments.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();

/** Montants lus en fin de morceaux, avec leur position. */
function amountsOf(line: Line): { value: number; seg: Segment; rest: string; explicitSign: boolean }[] {
  const out: { value: number; seg: Segment; rest: string; explicitSign: boolean }[] = [];
  for (const seg of line.segments) {
    const t = seg.text.trim();
    const m = AMOUNT_AT_END.exec(t);
    if (!m) continue;
    const value = parseAmountText(m[0].replace(/\s?(€|EUR)$/, ''));
    if (value === null) continue;
    out.push({ value, seg, rest: t.slice(0, m.index).trim(), explicitSign: Boolean(m[1]) });
  }
  return out;
}

function findColumns(line: Line): Columns | null {
  const cols: Columns = {};
  for (const seg of line.segments) {
    const n = normalize(seg.text);
    if (/^(DEBIT|DEBITS|DEBIT EUROS|DEBIT EUR)$/.test(n)) cols.debit = center(seg);
    else if (/^(CREDIT|CREDITS|CREDIT EUROS|CREDIT EUR)$/.test(n)) cols.credit = center(seg);
    else if (/^SOLDE/.test(n)) cols.balance = center(seg);
    else if (/\bDEBIT\b.*\bCREDIT\b/.test(n) && line.segments.length === 1) return null;
  }
  return cols.debit !== undefined && cols.credit !== undefined ? cols : null;
}

/** Colonne la plus proche du montant. */
function columnOf(seg: Segment, cols: Columns): 'debit' | 'credit' | 'balance' {
  const c = center(seg);
  const entries = (['debit', 'credit', 'balance'] as const)
    .filter((k) => cols[k] !== undefined)
    .map((k) => [k, Math.abs(c - (cols[k] as number))] as const)
    .sort((a, b) => a[1] - b[1]);
  return entries[0]?.[0] ?? 'debit';
}

/** Découpe le début de ligne en jetons positionnés (un morceau peut contenir plusieurs mots). */
function tokens(line: Line): Segment[] {
  const out: Segment[] = [];
  for (const seg of line.segments) {
    const words = seg.text.trim().split(/\s+/).filter(Boolean);
    const step = words.length ? (seg.x2 - seg.x) / seg.text.length : 0;
    let offset = 0;
    for (const w of words) {
      const i = seg.text.indexOf(w, offset);
      out.push({ x: seg.x + i * step, x2: seg.x + (i + w.length) * step, text: w });
      offset = i + w.length;
    }
  }
  return out;
}

const isJunk = (t: string) => !/[\p{L}\p{N}]/u.test(t);

function findClosingDate(lines: Line[]): string | undefined {
  const pick = (pred: (n: string) => boolean) => {
    for (const l of lines) {
      const text = lineText(l);
      if (pred(normalize(text))) {
        const d = findFullDates(text);
        if (d.length) return d.sort().at(-1);
      }
    }
    return undefined;
  };
  return (
    pick((n) => /ARRETE|PERIODE|DU \d+ .* AU \d+/.test(n)) ??
    pick((n) => /NOUVEAU SOLDE|SOLDE FINAL|SOLDE AU/.test(n)) ??
    lines.flatMap((l) => findFullDates(lineText(l))).sort().at(-1)
  );
}

const CIVILITY = /^(?:M\.?|MR\.?|MME|MLLE|MONSIEUR|MADAME|MADEMOISELLE|M\. ET MME|MR ET MME)\s+/i;

function findHolderAndNumber(lines: Line[]): { holder?: string; accountNumber?: string; accountLabel?: string } {
  let holder: string | undefined;
  let accountNumber: string | undefined;
  let accountLabel: string | undefined;
  for (const l of lines.slice(0, 120)) {
    const text = lineText(l);
    if (!accountNumber) {
      const m = /\bn[°o]\s*:?\s*([0-9][0-9 ]{5,}[0-9])/i.exec(text);
      if (m && /COMPTE|LIVRET|PEA|EPARGNE|CHEQUE|COURANT|LDD|LEP/.test(normalize(text))) {
        accountNumber = m[1]!.replace(/\s/g, '');
        accountLabel = text.slice(0, m.index).split(' - ').at(-1)?.trim() || undefined;
      }
    }
    if (!holder) {
      const m = /^((?:M\.?|MR\.?|MME|MLLE|MONSIEUR|MADAME)\s+[\p{L}' -]+?)\s+-\s+/iu.exec(text);
      if (m) holder = m[1]!.trim();
    }
  }
  return { holder, accountNumber, accountLabel };
}

/** Mots du nom du titulaire (sans civilité), pour reconnaître les virements vers soi-même. */
export function holderTokens(holder: string | undefined): string[] {
  if (!holder) return [];
  return normalize(holder.replace(CIVILITY, ''))
    .split(' ')
    .filter((w) => w.length >= 2 && !['ET', 'OU', 'M', 'MME', 'MLLE', 'MR'].includes(w));
}

function check(
  ops: RawOp[],
  opening: number | undefined,
  closing: number | undefined,
  totals: { debit: number; credit: number } | undefined,
): StatementCheck {
  const debit = sum(ops.filter((o) => o.amount < 0).map((o) => -o.amount));
  const credit = sum(ops.filter((o) => o.amount > 0).map((o) => o.amount));
  const problems: string[] = [];
  let checked = false;
  if (totals) {
    checked = true;
    if (Math.abs(totals.debit - debit) > 0.005 || Math.abs(totals.credit - credit) > 0.005) {
      problems.push('les totaux du relevé ne correspondent pas aux opérations lues');
    }
  }
  if (opening !== undefined && closing !== undefined) {
    checked = true;
    if (Math.abs(sum([opening, credit, -debit]) - closing) > 0.005) {
      problems.push('le solde final ne correspond pas');
    }
  }
  if (problems.length) return { status: 'mismatch', message: `Attention : ${problems.join(' et ')}. Vérifie les opérations.` };
  if (checked) return { status: 'ok', message: 'Totaux vérifiés : toutes les opérations ont été lues.' };
  return { status: 'unchecked', message: 'Le relevé ne donne pas de total : vérifie les opérations.' };
}

/** Regroupe les lignes d'une page dont les hauteurs diffèrent de moins de `tolerance`. */
export function mergeLines(lines: Line[], tolerance = 2.5): Line[] {
  const sorted = [...lines].sort((a, b) => a.page - b.page || b.y - a.y);
  const out: Line[] = [];
  for (const l of sorted) {
    const last = out.at(-1);
    if (last && last.page === l.page && Math.abs(last.y - l.y) <= tolerance) {
      last.segments = [...last.segments, ...l.segments].sort((a, b) => a.x - b.x);
    } else {
      out.push({ ...l, segments: [...l.segments].sort((a, b) => a.x - b.x) });
    }
  }
  return out;
}

export function parseStatementLines(input: Line[]): ParsedStatement {
  const lines = mergeLines(input);
  const closingDate = findClosingDate(lines);
  const { holder, accountNumber, accountLabel } = findHolderAndNumber(lines);

  let cols: Columns | null = null;
  const ops: RawOp[] = [];
  let opening: number | undefined;
  let closing: number | undefined;
  let totals: { debit: number; credit: number } | undefined;
  let current: { op: RawOp; page: number; y: number; labelX: number } | null = null;

  const signedFrom = (a: { value: number; seg: Segment; explicitSign: boolean }, text: string) => {
    if (a.explicitSign) return a.value;
    if (/DEBITEUR/.test(text)) return -Math.abs(a.value);
    if (cols && columnOf(a.seg, cols) === 'debit') return -Math.abs(a.value);
    return a.value;
  };

  for (const line of lines) {
    const header = findColumns(line);
    if (header) {
      cols = header;
      current = null;
      continue;
    }
    const text = lineText(line);
    const n = normalize(text);
    let toks = tokens(line);
    // Certaines banques impriment des codes techniques dans la marge gauche : on les saute.
    const first = toks.slice(0, 3).findIndex((t) => DATE_TOKEN.test(t.text));
    if (first > 0 && toks.slice(0, first).every((t) => /^\d+$/.test(t.text))) toks = toks.slice(first);
    const startsWithDate = toks[0] !== undefined && DATE_TOKEN.test(toks[0].text);
    const amounts = amountsOf(line);

    if (!startsWithDate) {
      if (/^TOTAL|TOTAL DES OPERATIONS|TOTAUX/.test(n) && amounts.length >= 2) {
        const [a, b] = amounts.slice(-2);
        totals = { debit: Math.abs(a!.value), credit: Math.abs(b!.value) };
        current = null;
        continue;
      }
      const isOpening = /ANCIEN SOLDE|SOLDE PRECEDENT|SOLDE INITIAL|SOLDE DEBUT|SOLDE D OUVERTURE|SOLDE REPORTE/.test(n);
      const isClosing = /NOUVEAU SOLDE|SOLDE FINAL|SOLDE FIN|SOLDE DE CLOTURE/.test(n);
      if ((isOpening || isClosing) && amounts.length) {
        const value = signedFrom(amounts.at(-1)!, n);
        if (isOpening && opening === undefined && ops.length === 0) opening = value;
        if (isClosing) closing = value;
        current = null;
        continue;
      }
      if (/^SOLDE\b/.test(n)) {
        current = null;
        continue;
      }
      // Ligne de détail sous une opération (référence, mandat…).
      if (
        current &&
        current.page === line.page &&
        current.y - line.y < 30 &&
        amounts.length === 0 &&
        (line.segments[0]?.x ?? 0) >= current.labelX - 4 &&
        !isJunk(text)
      ) {
        current.op.details.push(text);
        current.y = line.y;
        continue;
      }
      if (!isJunk(text)) current = null;
      continue;
    }

    // Ligne d'opération.
    const date = parseShortDate(toks[0]!.text, closingDate);
    const usable = amounts.filter((a) => !cols || columnOf(a.seg, cols) !== 'balance');
    const amount = usable.at(-1);
    if (!date || !amount) {
      current = null;
      continue;
    }
    let i = 1;
    if (toks[i] && DATE_TOKEN.test(toks[i]!.text)) i++;
    const labelX = toks[i]?.x ?? 0;
    const labelParts: string[] = [];
    for (const tok of toks.slice(i)) {
      if (tok.x >= amount.seg.x - 0.5) break;
      labelParts.push(tok.text);
    }
    if (amount.rest) {
      const restWords = amount.rest.split(/\s+/);
      // Le montant partageait un morceau avec la fin du libellé.
      labelParts.push(...restWords.filter((w) => !labelParts.includes(w)));
    }
    const label = labelParts.join(' ').replace(/\s+/g, ' ').trim();
    const op: RawOp = { date, label, details: [], amount: signedFrom(amount, n) };
    ops.push(op);
    current = { op, page: line.page, y: line.y, labelX };
  }

  return {
    ops,
    holder,
    accountNumber,
    accountLabel,
    openingBalance: opening,
    closingBalance: closing,
    closingDate,
    check: check(ops, opening, closing, totals),
    format: 'pdf',
  };
}
