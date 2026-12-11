import { describe, expect, it } from 'vitest';
import { parseReply } from './assistant';

describe('parseReply', () => {
  it('paragraphes, puces, gras et titres, sans HTML', () => {
    const blocks = parseReply('## En bref\nNvidia a **baissé de 5 %** hier.\n\n- Résultats\n- Taux <b>US</b>\n1. Un\nFin.');
    expect(blocks).toEqual([
      { kind: 'h', parts: [{ text: 'En bref', bold: false }] },
      { kind: 'p', parts: [{ text: 'Nvidia a ', bold: false }, { text: 'baissé de 5 %', bold: true }, { text: ' hier.', bold: false }] },
      { kind: 'ul', items: [[{ text: 'Résultats', bold: false }], [{ text: 'Taux <b>US</b>', bold: false }], [{ text: 'Un', bold: false }]] },
      { kind: 'p', parts: [{ text: 'Fin.', bold: false }] },
    ]);
  });
});
