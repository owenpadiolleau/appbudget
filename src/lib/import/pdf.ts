import { linesFromPdf, type PdfDoc } from './pdfLines';
import { parseStatementLines } from './statement';
import type { ParsedStatement } from './types';

/** Lit un relevé PDF sur l'appareil (rien n'est envoyé sur internet). pdf.js est chargé à la demande. */
export async function readPdfStatement(file: File): Promise<ParsedStatement> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  try {
    const lines = await linesFromPdf(doc as unknown as PdfDoc);
    if (lines.length === 0) {
      throw new Error('Ce PDF ne contient pas de texte (document scanné ?). Essaie l’export CSV ou OFX de ta banque.');
    }
    return parseStatementLines(lines);
  } finally {
    void task.destroy();
  }
}
