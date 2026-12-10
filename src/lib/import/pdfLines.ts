import type { Line } from './types';

/** Sous-ensemble de l'API pdf.js utilisé ici (permet de tester sans navigateur). */
export interface PdfTextItem {
  str?: string;
  transform?: number[];
  width?: number;
}
export interface PdfDoc {
  numPages: number;
  getPage(n: number): Promise<{ getTextContent(): Promise<{ items: PdfTextItem[] }> }>;
}

/** Transforme le texte positionné d'un PDF en lignes visuelles. */
export async function linesFromPdf(doc: PdfDoc): Promise<Line[]> {
  const lines: Line[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    for (const item of content.items) {
      const text = item.str ?? '';
      if (!text.trim() || !item.transform) continue;
      const x = item.transform[4] ?? 0;
      const y = item.transform[5] ?? 0;
      lines.push({ page: p, y, segments: [{ x, x2: x + (item.width ?? 0), text }] });
    }
  }
  return lines;
}
