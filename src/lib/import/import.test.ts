import { describe, expect, it } from 'vitest';
import { accountFlows, addHistory, investedByLine, type Account, type Transaction } from '../finance';
import {
  answerQuestion,
  categorize,
  classifySavingsOp,
  looksLikeSavingsStatement,
  statementKind,
  accountFromStatement,
  matchAccount,
  planSavingsImport,
  suggestedAccountName,
  displayName,
  holderTokens,
  merchantKey,
  similarKey,
  parseAmountText,
  parseCsvStatement,
  parseCsvStatements,
  parseOfxStatement,
  parseShortDate,
  parseStatementLines,
  planImport,
  questionsFor,
  ruleFrom,
  toTransactions,
  type CategorizeContext,
  type Line,
  type RawOp,
} from '.';

// Relevé entièrement fictif, mis en page comme un PDF (colonnes Débit ≈ 448, Crédit ≈ 531).
let y = 800;
const L = (...segs: [number, string, number?][]): Line => {
  y -= 12;
  return { page: 1, y, segments: segs.map(([x, text, w]) => ({ x, x2: x + (w ?? text.length * 5), text })) };
};
const debit = (s: string): [number, string, number] => [459 - s.length * 5, s, s.length * 5];
const credit = (s: string): [number, string, number] => [544 - s.length * 5, s, s.length * 5];

const fakePdf: Line[] = [
  L([388, "Date d'arrêté : 26 Janvier 2027"]),
  L([14, 'M. Dupont Jean - Compte Chèque n° 12345678901']),
  L([20, 'Date'], [79, 'Libellé des opérations'], [437, 'Débit', 22], [519, 'Crédit', 25]),
  L([206, 'Ancien solde créditeur au 26.12.2026'], credit('100,00')),
  L([6, '004512'], [19, '28.12'], [50, '28.12'], [79, 'Carte'], [117, 'X1234 Carrefour Market Lyon 27/12'], debit('12,50')),
  L([19, '02.01'], [50, '02.01'], [79, 'Virement'], [123, 'Vir Inst de Acme Sas'], credit('1 500,00'), [551, '¨', 9]),
  L([19, '03.01'], [50, '03.01'], [79, 'Prlv'], [114, 'Free Mobile'], debit('19,99')),
  L([79, 'Mandat 00ABC FR12ZZZ Core']),
  L([355, 'Solde au 03.01.27'], [514, '+ 1 567,51', 46]),
  L([19, '04.01'], [50, '04.01'], [79, 'Virement'], [123, 'Web M. Dupont Jean'], debit('1 000,00')),
  L([19, '05.01'], [50, '05.01'], [79, 'Virement'], [123, 'Wero de Mme Alice Martin'], credit('20,00')),
  L([289, 'Total des opérations'], debit('1 032,49'), credit('1 520,00')),
  L([198, 'Nouveau solde créditeur au 26.01.2027'], credit('587,51')),
  L([271, 'Page 1 / 1']),
];

describe('lecture des montants et dates', () => {
  it('lit les montants français', () => {
    expect(parseAmountText('1 373,44')).toBe(1373.44);
    expect(parseAmountText('- 0,05')).toBe(-0.05);
    expect(parseAmountText('964,11')).toBe(964.11);
    expect(parseAmountText('Solde')).toBeNull();
  });
  it("déduit l'année depuis la date d'arrêté", () => {
    expect(parseShortDate('28.12', '2027-01-26')).toBe('2026-12-28');
    expect(parseShortDate('02.01', '2027-01-26')).toBe('2027-01-02');
    expect(parseShortDate('02/01/2025', undefined)).toBe('2025-01-02');
  });
});

describe('relevé PDF', () => {
  const st = parseStatementLines(fakePdf);
  it('lit les opérations, leur sens et les détails', () => {
    expect(st.ops.map((o) => o.amount)).toEqual([-12.5, 1500, -19.99, -1000, 20]);
    expect(st.ops[0]).toMatchObject({ date: '2026-12-28', label: 'Carte X1234 Carrefour Market Lyon 27/12' });
    expect(st.ops[2]!.details).toEqual(['Mandat 00ABC FR12ZZZ Core']);
    expect(st.ops[1]!.details).toEqual([]);
  });
  it('lit titulaire, numéro, soldes et vérifie les totaux', () => {
    expect(st.holder).toBe('M. Dupont Jean');
    expect(st.accountNumber).toBe('12345678901');
    expect(st.openingBalance).toBe(100);
    expect(st.closingBalance).toBe(587.51);
    expect(st.closingDate).toBe('2027-01-26');
    expect(st.check.status).toBe('ok');
  });
  it('signale une opération manquante', () => {
    const broken = parseStatementLines(fakePdf.filter((l) => !l.segments.some((s) => s.text.includes('Free Mobile'))));
    expect(broken.check.status).toBe('mismatch');
  });
});

describe('CSV et OFX', () => {
  it('lit un CSV avec colonnes Débit / Crédit et libellés sur plusieurs lignes', () => {
    const csv = [
      'Téléchargement du 26/01/2027;',
      '',
      'Date;Libellé;Débit euros;Crédit euros;',
      '28/12/2026;"CARTE X1234 27/12 CARREFOUR\nLYON";12,50;;',
      '02/01/2027;"VIREMENT EN VOTRE FAVEUR\nACME SAS";;1 500,00;',
    ].join('\n');
    const st = parseCsvStatement(csv);
    expect(st.ops).toEqual([
      { date: '2026-12-28', label: 'CARTE X1234 27/12 CARREFOUR', details: ['LYON'], amount: -12.5 },
      { date: '2027-01-02', label: 'Virement ACME SAS', details: [], amount: 1500 },
    ]);
  });
  it('lit un export Crédit Agricole qui contient plusieurs comptes (faux fichier)', () => {
    const q = (s: string) => `"${s}"`;
    const csv = [
      'Téléchargement du 10/12/2026;',
      '',
      '',
      'M.       DUPONT JEAN',
      'Compte de Dépôt carte n° 12345678901;',
      'Solde au 10/12/2026 1 088,89 ',
      '',
      'Liste des opérations du compte entre le 01/01/2026 et le 10/12/2026;',
      '',
      "Date d'opération;Libellé;Débit euros;Crédit euros;",
      `10/12/2026;${q('Paiement par carte\nX1234 CARREFOUR CITY LYON  09/12 - Carrefour City\n\n\n')};7,93;;`,
      `09/12/2026;${q('Virement en votre faveur\nVIR INST de ACME - Paie novembre 2026 - DUPONT JEAN\nREF123')};;2 150,00;`,
      `08/12/2026;${q('Virement émis\nWero vers ALICE MARTIN\n01a2417ea0b4795a956a1ee2e665fd72')};6,85;;`,
      `08/12/2026;${q('Virement émis\n98765432100')};300,00;;`,
      `07/12/2026;${q('Retrait au distributeur\nX1234 LYON      06/12 17H43 - Carrefour')};20,00;;`,
      '',
      '',
      'Livret A carte n° 98765432100',
      '',
      'Solde au 10/12/2026 11 260,25 ',
      '',
      'Liste des opérations du compte entre le 01/01/2026 et le 10/12/2026;',
      '',
      "Date d'opération;Libellé;Débit euros;Crédit euros;",
      `08/12/2026;${q('Virement en votre faveur\nDE M.       DUPONT JEAN')};;300,00;`,
      '',
      'Compte espèce PEA carte n° 55544433322',
      'Solde au 10/12/2026 2,20 ',
      "Date d'opération;Libellé;Débit euros;Crédit euros;",
      `04/12/2026;${q('Achat en bourse\nIS.MSCI WLD SW.PEA UC.ETF EUR')};306,11;;`,
      `02/12/2026;${q("Versement d'espèces\n55544433322")};;300,00;`,
    ].join('\r\n');
    const [courant, livret, pea, ...rest] = parseCsvStatements(csv);
    expect(rest).toEqual([]);
    expect(courant).toMatchObject({ holder: 'M. DUPONT JEAN', accountLabel: 'Compte de Dépôt', accountNumber: '12345678901', closingBalance: 1088.89, closingDate: '2026-12-10' });
    expect(courant!.ops.map((o) => [o.label, o.amount])).toEqual([
      ['Carte X1234 CARREFOUR CITY LYON 09/12', -7.93],
      ['Virement VIR INST de ACME', 2150],
      ['Virement Wero vers ALICE MARTIN', -6.85],
      ['Virement 98765432100', -300],
      ['Ret DAB X1234 LYON 06/12 17H43', -20],
    ]);
    expect(courant!.ops.map((o) => merchantKey(o.label))).toEqual(['CARREFOUR CITY LYON', 'ACME', 'WERO ALICE MARTIN', '98765432100', 'RET DAB LYON']);
    expect(statementKind(courant!)).toBe('checking');
    expect(livret).toMatchObject({ accountLabel: 'Livret A', accountNumber: '98765432100', closingBalance: 11260.25, holder: 'M. DUPONT JEAN' });
    expect(statementKind(livret!)).toBe('livret');
    expect(livret!.ops).toEqual([{ date: '2026-12-08', label: 'Virement DE M. DUPONT JEAN', details: [], amount: 300 }]);
    expect(statementKind(pea!)).toBe('pea');
    expect(pea!.ops.map((o) => classifySavingsOp(o))).toEqual([
      { kind: 'buy', label: 'IS.MSCI WLD SW.PEA UC.ETF EUR' },
      { kind: 'deposit', label: 'Versement' },
    ]);
  });
  it('lit un CSV à colonne Montant signée', () => {
    const st = parseCsvStatement('date,description,amount\n2027-01-03,Netflix,-13.49\n2027-01-04,Salary,2000.00\n');
    expect(st.ops.map((o) => o.amount)).toEqual([-13.49, 2000]);
  });
  it('lit un OFX', () => {
    const ofx = `<OFX><BANKACCTFROM><ACCTID>12345678901</BANKACCTFROM><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20270103<TRNAMT>-19.99<FITID>1<NAME>PRLV FREE MOBILE</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20270102<TRNAMT>1500.00<FITID>2<NAME>VIR ACME<MEMO>SALAIRE JANVIER</STMTTRN>
</BANKTRANLIST><LEDGERBAL><BALAMT>587.51<DTASOF>20270126</LEDGERBAL></OFX>`;
    const st = parseOfxStatement(ofx);
    expect(st.ops).toHaveLength(2);
    expect(st.ops[1]).toMatchObject({ amount: 1500, label: 'VIR ACME', details: ['SALAIRE JANVIER'] });
    expect(st.closingBalance).toBe(587.51);
    expect(st.accountNumber).toBe('12345678901');
  });
});

const livret: Account = { id: 'livret', name: 'Livret A', icon: 'piggy', kind: 'precaution', owner: 'me', value: 0, number: '98765432100' };
const ctx: CategorizeContext = { rules: [], accounts: [livret], holder: holderTokens('M. Dupont Jean') };
const op = (label: string, amount: number, details: string[] = []): RawOp => ({ date: '2027-01-05', label, amount, details });

describe('classement automatique', () => {
  it('nettoie les libellés', () => {
    expect(merchantKey('Carte X9901 Carrefour City Marse 01/11')).toBe('CARREFOUR CITY MARSE');
    expect(merchantKey('Virement Wero de Mle Alice Martin')).toBe('WERO ALICE MARTIN');
    expect(merchantKey('Virement 98765432100')).toBe('98765432100');
    expect(displayName('Carte X1234 Uber * Eats Pending 20/11')).toBe('Uber Eats');
  });
  it('reconnaît les commerçants courants', () => {
    expect(categorize(op('Carte X1234 Pharmacie Auchan Lyon', -6), ctx).category).toBe('sante');
    expect(categorize(op('Carte X1234 Maxi Zoo Lyon', -6), ctx).category).toBe('animaux');
    expect(categorize(op('Ret DAB X1234 Lyon 04/11 17H43', -20), ctx).category).toBe('especes');
    expect(categorize(op('Virement Action Logement Services', 100), ctx)).toMatchObject({ type: 'income', category: 'aides', confidence: 'auto' });
    expect(categorize(op('Carte X1234 Zara Lyon', 30), ctx)).toMatchObject({ category: 'remboursement', confidence: 'auto' });
  });
  it('reconnaît un virement vers un de ses comptes par son numéro', () => {
    expect(categorize(op('Virement 98765432100', -300), ctx)).toMatchObject({ type: 'saving', targetAccountId: 'livret', confidence: 'auto' });
    expect(categorize(op('Versement', 50, ['De 98765432100']), ctx)).toMatchObject({ type: 'withdrawal', targetAccountId: 'livret' });
  });
  it('demande le compte pour un virement à son propre nom', () => {
    expect(categorize(op('Virement Web M. Dupont Jean', -1000), ctx)).toMatchObject({ type: 'saving', confidence: 'ask', question: 'target' });
    expect(categorize(op('Virement De M. Dupont Jean', 250), ctx)).toMatchObject({ type: 'withdrawal', question: 'target' });
  });
  it('retrouve le compte grâce au relevé du livret déjà importé', () => {
    const withHistory: Account = { ...livret, number: undefined, history: [{ id: 'h', date: '2027-01-04', kind: 'deposit', amount: 1000, label: 'Versement' }] };
    expect(categorize(op('Virement Web M. Dupont Jean', -1000), { ...ctx, accounts: [withHistory] })).toMatchObject({
      type: 'saving',
      targetAccountId: 'livret',
      confidence: 'auto',
    });
  });
  it('pose une question pour les inconnus, avec une supposition', () => {
    expect(categorize(op('Virement Wero de Mme Alice Martin', 20), ctx)).toMatchObject({ category: 'remboursement', confidence: 'ask' });
    expect(categorize(op('Virement Vir Inst de Acme Sas', 1500), ctx)).toMatchObject({ category: 'salaire', confidence: 'ask' });
    expect(categorize(op('Prlv Abonnement Inconnu', -9), ctx)).toMatchObject({ category: 'autres', confidence: 'ask' });
    expect(categorize(op('Virement Wero vers Alice Martin', -20), ctx)).toMatchObject({ confidence: 'ask' });
  });
  it('évite les questions inutiles', () => {
    // Carte chez un commerçant inconnu : rangé dans « Autres dépenses », sans question.
    expect(categorize(op('Carte X1234 Chez Bob', -9), ctx)).toMatchObject({ category: 'autres', confidence: 'auto', reason: 'Commerçant inconnu' });
    // Mots-clés génériques et enseignes courantes.
    expect(categorize(op('Carte X1234 TISSUS DU LAC LYON 04/07', -28), ctx).category).toBe('achats');
    expect(categorize(op('Carte X1234 STOKOMANI LYON 04/07', -15), ctx).category).toBe('achats');
    // Complément de la banque après le libellé (« … - Intermarché »).
    expect(categorize({ ...op('Carte X1234 INTERM ZORB 12 29/07', -12), details: ['Intermarché'] }, ctx).category).toBe('supermarche');
    // Motif clair d'un virement reçu, même d'un particulier.
    expect(categorize({ ...op('Virement VIR INST de ACME', 1500), details: ['Salaire septembre'] }, ctx)).toMatchObject({ category: 'salaire', confidence: 'auto' });
    // Argent reçu d'une enseigne : remboursement.
    expect(categorize(op('Virement ENGIE D0000012345678', 25), ctx)).toMatchObject({ category: 'remboursement', confidence: 'auto' });
  });
  it('regroupe les libellés coupés différemment par la banque', () => {
    expect(similarKey('WERO ALICE MARTI', 'WERO ALICE MARTINEZ')).toBe(true);
    expect(similarKey('WERO ALICE MARTINEZ', 'WERO ALICE DUPONT')).toBe(false);
    const rules = [{ key: 'WERO ALICE MARTINEZ', direction: 'in' as const, type: 'income' as const, category: 'remboursement' }];
    expect(categorize(op('Virement VIR INST WERO de MLE ALICE MARTI', 20), { ...ctx, rules }).confidence).toBe('rule');
  });
  it('applique les règles apprises, selon le sens', () => {
    const rules = [{ key: 'WERO ALICE MARTIN', direction: 'in' as const, type: 'income' as const, category: 'remboursement' }];
    expect(categorize(op('Virement Wero de Mme Alice Martin', 20), { ...ctx, rules }).confidence).toBe('rule');
    expect(categorize(op('Virement Wero vers Alice Martin', -20), { ...ctx, rules }).confidence).toBe('ask');
  });
});

describe('préparation de l’import', () => {
  const st = parseStatementLines(fakePdf);
  it('regroupe les questions par libellé et applique la réponse à tout le groupe', () => {
    const items = planImport(st, [], ctx);
    const qs = questionsFor(items);
    expect(qs.map((q) => q.kind)).toEqual(['category', 'target', 'category']);
    const salary = qs[0]!;
    expect(salary.name).toBe('Acme');
    const answer = { type: 'income' as const, category: 'salaire' };
    const next = answerQuestion(items, salary, answer);
    expect(questionsFor(next)).toHaveLength(2);
    expect(ruleFrom(salary, answer)).toEqual({ key: 'ACME', direction: 'in', type: 'income', category: 'salaire' });
  });
  it('ne réimporte pas un relevé déjà importé et repère les saisies manuelles', () => {
    let n = 0;
    const first = toTransactions(planImport(st, [], ctx), { newId: () => `t${n++}`, moveBalances: false });
    expect(first).toHaveLength(5);
    const again = planImport(st, first, ctx);
    expect(again.every((it) => it.duplicate === 'exact' && !it.include)).toBe(true);

    const manual: Transaction = { id: 'm', type: 'expense', name: 'Courses', category: 'supermarche', amount: 12.5, date: '2026-12-29' };
    const withManual = planImport(st, [manual], ctx);
    expect(withManual[0]).toMatchObject({ duplicate: 'probable', include: false });
  });
  it('crée des opérations prêtes pour le budget', () => {
    const items = planImport(st, [], { ...ctx, holder: [] });
    const txs = toTransactions(items, { newId: () => 'x', moveBalances: true });
    expect(txs[0]).toMatchObject({ type: 'expense', category: 'supermarche', amount: 12.5, name: 'Carrefour Market Lyon', date: '2026-12-28' });
    expect(txs[0]!.importId).toBe('2026-12-28|-1250|CARREFOUR MARKET LYON|1');
  });
});

describe('relevés d’épargne', () => {
  const livretSt = parseStatementLines([
    { page: 1, y: 700, segments: [{ x: 14, x2: 300, text: 'M. Dupont Jean - Livret A n° 55555555555' }] },
    { page: 1, y: 690, segments: [{ x: 20, x2: 40, text: 'Date' }, { x: 437, x2: 459, text: 'Débit' }, { x: 519, x2: 544, text: 'Crédit' }] },
    { page: 1, y: 680, segments: [{ x: 19, x2: 40, text: '02.11.2026' }, { x: 79, x2: 200, text: 'Virement De M. Dupont Jean' }, { x: 520, x2: 544, text: '200,00' }] },
    { page: 1, y: 670, segments: [{ x: 19, x2: 40, text: '05.11.2026' }, { x: 79, x2: 200, text: 'Virement Web M. Dupont Jean' }, { x: 430, x2: 459, text: '50,00' }] },
    { page: 1, y: 660, segments: [{ x: 19, x2: 40, text: '31.12.2026' }, { x: 79, x2: 200, text: 'Intérêts créditeurs' }, { x: 520, x2: 544, text: '12,40' }] },
  ]);
  it('reconnaît un relevé de livret et le bon compte', () => {
    expect(livretSt.accountLabel).toBe('Livret A');
    expect(looksLikeSavingsStatement(livretSt)).toBe(true);
    expect(looksLikeSavingsStatement(parseStatementLines(fakePdf))).toBe(false);
    expect(matchAccount(livretSt, [livret])?.id).toBe('livret');
    expect(matchAccount({ ...livretSt, accountNumber: undefined }, [livret])?.id).toBe('livret');
    expect(suggestedAccountName(livretSt)).toBe('Livret A');
  });
  it('dit quel type de relevé c’est et crée le compte qui va avec', () => {
    expect(statementKind(livretSt)).toBe('livret');
    expect(statementKind({ ...livretSt, accountLabel: 'PEA' })).toBe('pea');
    expect(statementKind(parseStatementLines(fakePdf))).toBe('checking');
    expect(accountFromStatement(livretSt, 'x')).toMatchObject({ id: 'x', name: 'Livret A', kind: 'precaution', value: 0, number: '55555555555' });
    expect(accountFromStatement({ ...livretSt, accountLabel: 'PEA' }, 'y')).toMatchObject({ name: 'PEA', kind: 'invest', cash: 0, holdings: [] });
  });
  it('classe les mouvements et ne les ajoute qu’une fois', () => {
    const plan = planSavingsImport(livretSt, livret);
    expect(plan.ops.map((o) => o.kind)).toEqual(['deposit', 'withdrawal', 'interest']);
    const acc = addHistory(livret, plan.ops);
    expect(accountFlows(acc, '2026-11')).toMatchObject({ deposit: 200, withdrawal: 50 });
    expect(planSavingsImport(livretSt, acc)).toEqual({ ops: [], duplicates: 3 });
  });
  it('lit les achats d’un PEA et le montant investi par ligne', () => {
    expect(classifySavingsOp(op('Achat Vinci', -110.48))).toEqual({ kind: 'buy', label: 'Vinci' });
    expect(classifySavingsOp(op('Achat Taxe Tf Vinci', -0.44)).kind).toBe('fee');
    expect(classifySavingsOp(op('Versement 12345678901', 300)).kind).toBe('deposit');
    const pea: Account = { id: 'pea', name: 'PEA', icon: 'x', kind: 'invest', owner: 'me', cash: 0, holdings: [] };
    const withOps = addHistory(pea, [
      { id: '1', date: '2026-11-04', kind: 'buy', amount: 110.48, label: 'Vinci' },
      { id: '2', date: '2026-11-04', kind: 'fee', amount: 0.44, label: 'Taxe Tf Vinci' },
      { id: '3', date: '2026-11-02', kind: 'buy', amount: 306.11, label: 'ETF World' },
    ]);
    expect(investedByLine(withOps).map((l) => [l.name, l.invested])).toEqual([['ETF World', 306.11], ['Vinci', 110.92]]);
  });
});
