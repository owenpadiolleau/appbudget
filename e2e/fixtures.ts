import { crc32, deflateSync } from 'node:zlib';

/**
 * Faux relevés pour les tests de bout en bout (jamais de vrai relevé dans le dépôt).
 * On fabrique de vrais PDF texte, positionnés comme ceux d'une banque : date, libellé, colonnes Débit / Crédit.
 */

type Seg = [x: number, text: string];

/** PDF d'une page avec du texte à des positions données (police Helvetica, encodage WinAnsi pour les accents). */
export function makePdf(lines: Seg[][]): Buffer {
  const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  let y = 800;
  const ops: string[] = [];
  for (const line of lines) {
    for (const [x, text] of line) ops.push(`BT /F1 8 Tf ${x} ${y} Td (${esc(text)}) Tj ET`);
    y -= 14;
  }
  const content = Buffer.from(ops.join('\n'), 'latin1');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets: number[] = [];
  let length = parts[0]!.length;
  const push = (b: Buffer) => {
    parts.push(b);
    length += b.length;
  };
  objects.forEach((o, i) => {
    offsets.push(length);
    push(Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1'));
  });
  offsets.push(length);
  push(Buffer.concat([Buffer.from(`5 0 obj\n<< /Length ${content.length} >>\nstream\n`, 'latin1'), content, Buffer.from('\nendstream\nendobj\n', 'latin1')]));
  const xref = length;
  push(
    Buffer.from(
      `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
      'latin1',
    ),
  );
  return Buffer.concat(parts);
}

// Helvetica 8 pt : ~4,4 pt par caractère ; on aligne les montants à droite de leur colonne.
const debit = (s: string): Seg => [459 - s.length * 4.4, s];
const credit = (s: string): Seg => [544 - s.length * 4.4, s];
const head: Seg[] = [[20, 'Date'], [79, 'Libellé des opérations'], [437, 'Débit'], [519, 'Crédit']];

/** Compte courant de novembre 2026 : salaire le 27 octobre, courses, abonnement, virement vers le livret, Wero reçu. */
export const courantPdf = () =>
  makePdf([
    [[388, "Date d'arrêté : 26 Novembre 2026"]],
    [[14, 'M. Dupont Jean - Compte Chèque n° 12345678901']],
    head,
    [[206, 'Ancien solde créditeur au 26.10.2026'], credit('100,00')],
    [[19, '27.10'], [50, '27.10'], [79, 'Virement'], [123, 'Vir Inst de Acme Sas'], credit('1 500,00')],
    [[19, '03.11'], [50, '03.11'], [79, 'Carte'], [117, 'X1234 Carrefour Market Lyon'], debit('62,40')],
    [[19, '05.11'], [50, '05.11'], [79, 'Prlv'], [114, 'Free Mobile'], debit('19,99')],
    [[19, '08.11'], [50, '08.11'], [79, 'Carte'], [117, 'X1234 Boulangerie Du Coin'], debit('8,20')],
    [[19, '10.11'], [50, '10.11'], [79, 'Virement'], [123, 'Web M. Dupont Jean'], debit('200,00')],
    [[19, '12.11'], [50, '12.11'], [79, 'Virement'], [123, 'Wero de Mme Alice Martin'], credit('15,00')],
    [[19, '15.11'], [50, '15.11'], [79, 'Carte'], [117, 'X1234 Zorblux Gadgets'], debit('45,00')],
    [[289, 'Total des opérations'], debit('335,59'), credit('1 515,00')],
    [[198, 'Nouveau solde créditeur au 26.11.2026'], credit('1 279,41')],
    [[271, 'Page 1 / 1']],
  ]);

export const livretPdf = () =>
  makePdf([
    [[388, "Date d'arrêté : 30 Novembre 2026"]],
    [[14, 'M. Dupont Jean - Livret A n° 55555555555']],
    head,
    [[206, 'Ancien solde créditeur au 31.10.2026'], credit('1 000,00')],
    [[19, '10.11.2026'], [79, 'Virement De M. Dupont Jean'], credit('200,00')],
    [[289, 'Total des opérations'], debit('0,00'), credit('200,00')],
    [[198, 'Nouveau solde créditeur au 30.11.2026'], credit('1 200,00')],
  ]);

export const peaPdf = () =>
  makePdf([
    [[388, "Date d'arrêté : 30 Novembre 2026"]],
    [[14, 'M. Dupont Jean - PEA n° 77777777777']],
    head,
    [[206, 'Ancien solde créditeur au 31.10.2026'], credit('0,00')],
    [[19, '02.11.2026'], [79, 'Virement De M. Dupont Jean'], credit('300,00')],
    [[19, '03.11.2026'], [79, 'Achat Vinci'], debit('110,48')],
    [[19, '03.11.2026'], [79, 'Achat Taxe Tf Vinci'], debit('0,44')],
    [[289, 'Total des opérations'], debit('110,92'), credit('300,00')],
    [[198, 'Nouveau solde créditeur au 30.11.2026'], credit('189,08')],
  ]);

/** Petite image PNG unie (photo de profil), fabriquée à la volée. */
export function photoPng(size = 8): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8 bits
  ihdr[9] = 2; // RVB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([16, 163, 127]))]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Faux export CSV « toutes mes opérations » du Crédit Agricole : trois comptes à la suite, encodé en Latin-1,
 * libellés sur plusieurs lignes, colonnes Débit / Crédit. Aucune donnée réelle.
 */
export function caCsv(): Buffer {
  const q = (s: string) => `"${s}\n\n\n"`;
  const section = (title: string, balance: string, rows: string[]) => [
    title,
    `Solde au 10/12/2026 ${balance} `,
    '',
    'Liste des opérations du compte entre le 01/01/2026 et le 10/12/2026;',
    '',
    "Date d'opération;Libellé;Débit euros;Crédit euros;",
    ...rows,
    '',
    '',
  ];
  const lines = [
    'Téléchargement du 10/12/2026;',
    '',
    '',
    'M.       DUPONT JEAN',
    ...section('Compte de Dépôt carte n° 12345678901;', '1 088,89', [
      `09/12/2026;${q('Paiement par carte\nX1234 CARREFOUR CITY LYON  08/12 - Carrefour City')};42,10;;`,
      `05/11/2026;${q('Prélèvement\nNETFLIX.COM - Abonnement')};13,49;;`,
      `04/11/2026;${q('Virement émis\n98765432100')};300,00;;`,
    ]),
    ...section('Livret A carte n° 98765432100', '1 300,00', [
      `04/11/2026;${q('Virement en votre faveur\nDE M.       DUPONT JEAN')};;300,00;`,
      `02/01/2026;${q('Virement en votre faveur\nDE M.       DUPONT JEAN')};;1 000,00;`,
    ]),
    ...section('Compte espèce PEA carte n° 55544433322', '2,20', [
      `04/12/2026;${q('Achat en bourse\nVINCI')};110,48;;`,
      `02/12/2026;${q("Versement d'espèces\n55544433322")};;112,68;`,
    ]),
  ];
  return Buffer.from(lines.join('\r\n'), 'latin1');
}
