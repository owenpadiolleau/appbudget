import { parseCsvStatements } from './csv';
import { parseOfxStatement } from './ofx';
import type { ParsedStatement } from './types';

export const ACCEPTED_FILES = '.pdf,.csv,.ofx,.qfx,.txt,application/pdf,text/csv';

/** Lit un relevé (PDF, CSV ou OFX), entièrement sur l'appareil. Un export CSV peut contenir plusieurs comptes. */
export async function readStatementFile(file: File): Promise<ParsedStatement[]> {
  const name = file.name.toLowerCase();
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const isPdf = name.endsWith('.pdf') || String.fromCharCode(...head) === '%PDF-';
  if (isPdf) {
    const { readPdfStatement } = await import('./pdf');
    return [await readPdfStatement(file)];
  }
  const buffer = await file.arrayBuffer();
  // Beaucoup de banques françaises exportent encore en Windows-1252.
  let text = new TextDecoder('utf-8').decode(buffer);
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buffer);
  if (/<OFX>|<STMTTRN>|OFXHEADER/i.test(text)) return [parseOfxStatement(text)];
  return parseCsvStatements(text);
}
