import type { ParsedStatement, RawOp } from './types';
import { parseAmountText } from './text';

const tag = (block: string, name: string): string | undefined => {
  const m = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block);
  return m?.[1]?.trim() || undefined;
};

const ofxDate = (raw: string | undefined): string | null => {
  const m = raw ? /^(\d{4})(\d{2})(\d{2})/.exec(raw) : null;
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&quot;/g, '"');

/** Lit un fichier OFX / QFX (format d'échange proposé par la plupart des banques). */
export function parseOfxStatement(text: string): ParsedStatement {
  const ops: RawOp[] = [];
  for (const m of text.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi)) {
    const block = m[1]!;
    const date = ofxDate(tag(block, 'DTPOSTED'));
    const amount = parseAmountText((tag(block, 'TRNAMT') ?? '').replace(',', '.'), false);
    if (!date || amount === null || amount === 0) continue;
    const name = decode(tag(block, 'NAME') ?? '');
    const memo = decode(tag(block, 'MEMO') ?? '');
    const label = name || memo;
    ops.push({ date, label, details: memo && memo !== label ? [memo] : [], amount });
  }
  if (ops.length === 0) throw new Error('Aucune opération trouvée dans ce fichier OFX.');
  const ledger = /<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|$)/i.exec(text)?.[1];
  const closing = ledger ? parseAmountText((tag(ledger, 'BALAMT') ?? '').replace(',', '.'), false) : null;
  return {
    ops,
    accountNumber: tag(text, 'ACCTID'),
    closingBalance: closing ?? undefined,
    closingDate: ofxDate(ledger ? tag(ledger, 'DTASOF') : undefined) ?? ops.map((o) => o.date).sort().at(-1),
    check: { status: 'unchecked', message: `${ops.length} opérations lues.` },
    format: 'ofx',
  };
}
