import { sum } from '../finance';
import type { ParsedStatement, RawOp } from './types';
import { findFullDates, normalize, parseAmountText } from './text';

/** Découpe un CSV (guillemets, retours à la ligne dans les champs). */
export function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.map((r) => r.map((f) => f.trim()));
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 30).join('\n');
  const counts = [';', ',', '\t', '|'].map((d) => [d, sample.split(d).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0]![0];
}

interface Header {
  row: number;
  date: number;
  label: number[];
  amount?: number;
  debit?: number;
  credit?: number;
}

function headerAt(cells: string[], r: number): Header | null {
  const norm = cells.map(normalize);
  const idx = (re: RegExp) => norm.findIndex((c) => re.test(c));
  let date = idx(/^DATE( (D )?(OPERATION|OPE|COMPTABLE|COMPTABILISATION))?$/);
  if (date < 0) date = idx(/^DATE/);
  const label = norm
    .map((c, i) => [c, i] as const)
    .filter(([c]) => /LIBELLE|DESCRIPTION|INTITULE|OPERATION$|^NATURE|DETAIL|BENEFICIAIRE|^TIERS/.test(c) && !/^DATE/.test(c))
    .map(([, i]) => i);
  const amount = idx(/^MONTANT|^AMOUNT|^SOMME/);
  const debit = idx(/^DEBIT/);
  const credit = idx(/^CREDIT/);
  if (date < 0 || !label.length || (amount < 0 && (debit < 0 || credit < 0))) return null;
  return {
    row: r,
    date,
    label,
    amount: amount >= 0 ? amount : undefined,
    debit: debit >= 0 ? debit : undefined,
    credit: credit >= 0 ? credit : undefined,
  };
}

/** Toutes les lignes de titres de colonnes : un export peut contenir plusieurs comptes à la suite. */
function findHeaders(rows: string[][]): Header[] {
  const out: Header[] = [];
  for (let r = 0; r < rows.length; r++) {
    // Une ligne de titres ne contient ni montant ni date complète.
    const cells = rows[r]!;
    if (cells.length < 2 || cells.some((c) => /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d,\d{2}\b/.test(c))) continue;
    const h = headerAt(cells, r);
    if (h) out.push(h);
  }
  return out;
}

function csvDate(raw: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return findFullDates(raw)[0] ?? null;
}

const csvAmount = (raw: string): number | null => {
  const clean = raw.replace(/€|EUR/g, '').replace(/[\u00a0\u202f]/g, ' ').trim();
  if (!clean) return null;
  // « 1,234.56 » (format anglais) → « 1234.56 ».
  const english = /^[+-]?\d{1,3}(,\d{3})+\.\d{1,2}$/.test(clean) ? clean.replace(/,/g, '') : clean;
  return parseAmountText(english, false);
};

/**
 * Libellé sur plusieurs lignes dont la première ne dit que le type d'opération (export Crédit Agricole :
 * « Paiement par carte⏎X9901 CARREFOUR CITY MARSE 07/12 - Carrefour City »). On le réécrit comme sur le relevé PDF
 * (« Carte X9901 CARREFOUR CITY MARSE 07/12 ») pour reconnaître le commerçant et les opérations déjà importées.
 */
const OPERATION_TYPES: [RegExp, string][] = [
  [/^(PAIEMENT PAR CARTE|PAIEMENT CARTE|CARTE)$/, 'Carte'],
  [/^VIREMENT( EN VOTRE FAVEUR| EMIS| RECU| SEPA( EMIS| RECU)?)?$/, 'Virement'],
  [/^PRELEVEMENT( SEPA)?$/, 'Prlv'],
  [/^RETRAIT (AU DISTRIBUTEUR|DAB)$/, 'Ret DAB'],
  [/^RETRAIT( D ESPECES)?$/, 'Retrait'],
  [/^VERSEMENT( D ESPECES)?$/, 'Versement'],
  [/^ACHAT( EN BOURSE)?$/, 'Achat'],
  [/^VENTE( EN BOURSE)?$/, 'Vente'],
  [/^PAIEMENT DE COUPONS?$/, 'Coupon'],
  [/^REMISE DE CHEQUES?$/, 'Remise chèque'],
  [/^AVOIR$/, 'Avoir'],
];

function labelFrom(parts: string[]): { label: string; details: string[] } {
  const [first = '', second, ...others] = parts;
  const prefix = second ? OPERATION_TYPES.find(([re]) => re.test(normalize(first)))?.[1] : undefined;
  if (!prefix || !second) return { label: first, details: parts.slice(1) };
  // « … 07/12 - Carrefour City » : la suite après « - » est un complément, pas le nom à reconnaître.
  const [main = '', ...extra] = second.split(/\s+-\s+/);
  return { label: `${prefix} ${main}`.trim(), details: [...extra, ...others] };
}

/** En-tête d'un compte dans l'export (lignes avant le tableau) : titulaire, intitulé, numéro, solde. */
function readPreamble(rows: string[][]): Pick<ParsedStatement, 'holder' | 'accountLabel' | 'accountNumber' | 'closingBalance' | 'closingDate'> {
  const out: ReturnType<typeof readPreamble> = {};
  for (const row of rows) {
    const text = row.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const holder = /^(M\.?|MME|MLLE|MLE|MR|MONSIEUR|MADAME)\s+\S.*$/i.exec(text);
    if (holder && !/\bn°|\d{5,}/i.test(text)) out.holder = text;
    const account = /^(.+?)\s+(?:carte\s+)?n°\s*([0-9][0-9 ]{4,})/i.exec(text);
    if (account) {
      out.accountLabel = account[1]!.trim();
      out.accountNumber = account[2]!.replace(/\s/g, '');
    }
    const balance = /solde au (\d{1,2}[./-]\d{1,2}[./-]\d{4})\s*:?\s*([+-]?[\d\s.,]+)/i.exec(text);
    if (balance) {
      const value = csvAmount(balance[2]!);
      const date = findFullDates(balance[1]!)[0];
      if (value !== null && date) {
        out.closingBalance = value;
        out.closingDate = date;
      }
    }
  }
  return out;
}

function opFrom(row: string[], header: Header): RawOp | null {
  const date = csvDate(row[header.date] ?? '');
  if (!date) return null;
  let amount: number | null = null;
  if (header.amount !== undefined) amount = csvAmount(row[header.amount] ?? '');
  else {
    const d = csvAmount(row[header.debit!] ?? '');
    const c = csvAmount(row[header.credit!] ?? '');
    if (d) amount = -Math.abs(d);
    else if (c) amount = Math.abs(c);
  }
  if (amount === null || amount === 0) return null;
  const parts = header.label.map((i) => row[i] ?? '').join('\n').split(/\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { date, amount, ...labelFrom(parts) };
}

/**
 * Lit l'export CSV d'une banque (colonnes détectées par leur titre). Un export peut contenir plusieurs comptes
 * (compte courant, Livret A, PEA…) : on renvoie un relevé par compte, dans l'ordre du fichier.
 */
export function parseCsvStatements(text: string): ParsedStatement[] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = parseCsvRows(clean, detectDelimiter(clean));
  const headers = findHeaders(rows);
  if (!headers.length) throw new Error('Colonnes introuvables : il faut au moins une date, un libellé et un montant.');
  let holder: string | undefined;
  const statements: ParsedStatement[] = [];
  headers.forEach((header, i) => {
    const end = headers[i + 1]?.row ?? rows.length;
    // Les lignes d'en-tête du compte sont juste au-dessus du tableau, après les opérations du compte précédent.
    let top = header.row;
    const floor = i === 0 ? 0 : headers[i - 1]!.row + 1;
    while (top > floor && !opFrom(rows[top - 1]!, header)) top--;
    const meta = readPreamble(rows.slice(top, header.row));
    holder = meta.holder ?? holder;
    const ops = rows.slice(header.row + 1, end).map((r) => opFrom(r, header)).filter((o): o is RawOp => o !== null);
    if (!ops.length) return;
    const dates = ops.map((o) => o.date).sort();
    const total = sum(ops.map((o) => o.amount));
    statements.push({
      ops,
      ...meta,
      holder,
      closingDate: meta.closingDate ?? dates.at(-1),
      check: {
        status: 'unchecked',
        message: `${ops.length} opérations lues (${total >= 0 ? 'solde positif' : 'solde négatif'} sur la période). Le fichier ne donne pas de total à vérifier.`,
      },
      format: 'csv',
    });
  });
  return statements;
}

/** Premier compte d'un export CSV. */
export function parseCsvStatement(text: string): ParsedStatement {
  const first = parseCsvStatements(text)[0];
  if (!first) throw new Error('Aucune opération trouvée dans ce fichier.');
  return first;
}
