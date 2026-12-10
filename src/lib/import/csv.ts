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

function findHeader(rows: string[][]): Header | null {
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const cells = rows[r]!.map(normalize);
    const idx = (re: RegExp) => cells.findIndex((c) => re.test(c));
    let date = idx(/^DATE( (OPERATION|OPE|COMPTABLE|COMPTABILISATION))?$/);
    if (date < 0) date = idx(/^DATE/);
    const label = cells
      .map((c, i) => [c, i] as const)
      .filter(([c]) => /LIBELLE|DESCRIPTION|INTITULE|OPERATION$|^NATURE|DETAIL|BENEFICIAIRE|^TIERS/.test(c) && !/^DATE/.test(c))
      .map(([, i]) => i);
    const amount = idx(/^MONTANT|^AMOUNT|^SOMME/);
    const debit = idx(/^DEBIT/);
    const credit = idx(/^CREDIT/);
    if (date >= 0 && label.length && (amount >= 0 || (debit >= 0 && credit >= 0))) {
      return {
        row: r,
        date,
        label,
        amount: amount >= 0 ? amount : undefined,
        debit: debit >= 0 ? debit : undefined,
        credit: credit >= 0 ? credit : undefined,
      };
    }
  }
  return null;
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

/** Lit l'export CSV d'une banque (colonnes détectées par leur titre). */
export function parseCsvStatement(text: string): ParsedStatement {
  const rows = parseCsvRows(text.replace(/^﻿/, ''), detectDelimiter(text));
  const header = findHeader(rows);
  if (!header) throw new Error('Colonnes introuvables : il faut au moins une date, un libellé et un montant.');
  const ops: RawOp[] = [];
  for (const row of rows.slice(header.row + 1)) {
    const date = csvDate(row[header.date] ?? '');
    if (!date) continue;
    let amount: number | null = null;
    if (header.amount !== undefined) amount = csvAmount(row[header.amount] ?? '');
    else {
      const d = csvAmount(row[header.debit!] ?? '');
      const c = csvAmount(row[header.credit!] ?? '');
      if (d) amount = -Math.abs(d);
      else if (c) amount = Math.abs(c);
    }
    if (amount === null || amount === 0) continue;
    const parts = header.label.map((i) => row[i] ?? '').join('\n').split(/\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    ops.push({ date, label: parts[0] ?? '', details: parts.slice(1), amount });
  }
  const dates = ops.map((o) => o.date).sort();
  return {
    ops,
    closingDate: dates.at(-1),
    check: {
      status: 'unchecked',
      message: `${ops.length} opérations lues (${sum(ops.map((o) => o.amount)) >= 0 ? 'solde positif' : 'solde négatif'} sur la période). Le fichier ne donne pas de total à vérifier.`,
    },
    format: 'csv',
  };
}
