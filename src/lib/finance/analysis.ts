import { formatEURRound, formatPct } from '../format';
import { investedByLine, lineKey } from './accountHistory';
import { accountGain, accountValue, holdingValue, isPortfolio } from './accounts';
import { sum, round2 } from './money';
import { addMonths, monthOf } from './months';
import { ownerShare } from './networth';
import { ASSET_LABEL, assetKind, portfolioSummary } from './portfolio';
import { averageExpenses, monthlyTrend } from './review';
import type { Account, AssetKind, Month, Transaction } from './types';

/** Repères réglementaires (France) utilisés par les conseils. */
export const PEA_DEPOSIT_CAP = 150_000;
export const LIVRET_A_CAP = 22_950;

export interface MonthlyFlow {
  month: Month;
  amount: number;
}

/** Comptes de la personne (ses comptes à 100 %, les comptes joints à 50 %, pas ceux du partenaire). */
const mine = (accounts: readonly Account[]) =>
  accounts.map((a) => ({ a, part: ownerShare(a.owner, 'me') })).filter((x) => x.part > 0);

/**
 * Argent versé chaque mois sur les comptes d'investissement : d'après les relevés importés,
 * sinon d'après les virements d'épargne saisis dans le budget.
 */
export function investDeposits(accounts: readonly Account[], txs: readonly Transaction[], end: Month, count = 12): MonthlyFlow[] {
  const byMonth = new Map<Month, number[]>();
  const push = (date: string, amount: number) => {
    const m = monthOf(date);
    byMonth.set(m, [...(byMonth.get(m) ?? []), amount]);
  };
  for (const { a, part } of mine(accounts)) {
    if (a.kind !== 'invest') continue;
    if (a.history?.length) {
      for (const op of a.history) {
        if (op.kind === 'deposit') push(op.date, op.amount * part);
        if (op.kind === 'withdrawal') push(op.date, -op.amount * part);
      }
    } else {
      for (const t of txs) {
        if (t.targetAccountId !== a.id) continue;
        if (t.type === 'saving') push(t.date, t.amount * part);
        if (t.type === 'withdrawal') push(t.date, -t.amount * part);
      }
    }
  }
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(end, i - count + 1);
    return { month, amount: sum(byMonth.get(month) ?? []) };
  });
}

export type SliceKind = AssetKind | 'cash' | 'other' | 'precaution';

export const SLICE_LABEL: Record<SliceKind, string> = {
  etf: 'ETF',
  stock: 'Actions',
  crypto: 'Crypto',
  cash: 'Liquidités en bourse',
  other: 'Autres placements',
  precaution: 'Épargne de précaution',
};

export interface Slice {
  kind: SliceKind;
  value: number;
  share: number;
}

export interface Line {
  name: string;
  kind: AssetKind;
  value: number;
  /** Poids dans les lignes en bourse et crypto. */
  share: number;
}

export interface InvestorProfile {
  /** Versements des 12 derniers mois (du plus ancien au plus récent). */
  months: MonthlyFlow[];
  /** Mois écoulés depuis le premier versement (au plus 12). */
  spanMonths: number;
  /** Mois avec un versement sur cette période. */
  activeMonths: number;
  /** Versé en moyenne par mois sur cette période. */
  monthlyAverage: number;
  /** Au moins 3 mois de recul et un versement 3 mois sur 4. */
  regular: boolean;
  /** Épargne totale (précaution + placements). */
  total: number;
  invested: number;
  precaution: number;
  allocation: Slice[];
  lines: Line[];
  /** Liquidités qui dorment sur les comptes-titres. */
  idleCash: number;
  /** Part des liquidités dans les comptes-titres. */
  idleShare: number;
  /** Frais de courtage / taxes lus dans les relevés, et leur part dans les achats. */
  fees: { amount: number; share: number } | null;
  /** Plus-value des comptes-titres dont on connaît le versé. */
  gain: { amount: number; pct: number } | null;
  title: string;
  tags: string[];
}

const share = (part: number, total: number) => (total > 0 ? part / total : 0);

/** Comment la personne épargne et investit, d'après ses comptes, ses relevés et son budget. */
export function investorProfile(accounts: readonly Account[], txs: readonly Transaction[], now: Month): InvestorProfile {
  const months = investDeposits(accounts, txs, now, 12);
  const first = months.findIndex((m) => m.amount > 0);
  // Le mois en cours ne compte que s'il a déjà reçu son versement.
  const lastIndex = (months.at(-1)?.amount ?? 0) > 0 ? months.length - 1 : months.length - 2;
  const span = first === -1 || lastIndex < first ? [] : months.slice(first, lastIndex + 1);
  const activeMonths = span.filter((m) => m.amount > 0).length;
  const monthlyAverage = span.length ? round2(sum(span.map((m) => m.amount)) / span.length) : 0;

  const values: Record<SliceKind, number[]> = { etf: [], stock: [], crypto: [], cash: [], other: [], precaution: [] };
  const lines: Omit<Line, 'share'>[] = [];
  const fees: number[] = [];
  const buys: number[] = [];
  const gains: number[] = [];
  const deposited: number[] = [];
  for (const { a, part } of mine(accounts)) {
    if (a.kind === 'precaution') {
      values.precaution.push(accountValue(a) * part);
      continue;
    }
    if (!isPortfolio(a)) {
      values.other.push(accountValue(a) * part);
      continue;
    }
    values.cash.push((a.cash ?? 0) * part);
    for (const h of a.holdings ?? []) {
      const kind = assetKind(h);
      const value = holdingValue(h) * part;
      values[kind].push(value);
      lines.push({ name: h.name, kind, value });
    }
    // Achats des relevés pas encore suivis en ligne : comptés au prix d'achat, nature devinée depuis le libellé.
    const tracked = new Set((a.holdings ?? []).map((h) => lineKey(h.opLabel ?? h.name)));
    for (const l of investedByLine(a)) {
      if (tracked.has(lineKey(l.name)) || l.invested <= 0) continue;
      const kind = assetKind({ name: l.name });
      values[kind].push(l.invested * part);
      lines.push({ name: l.name, kind, value: l.invested * part });
    }
    for (const op of a.history ?? []) {
      if (op.kind === 'fee') fees.push(op.amount * part);
      if (op.kind === 'buy') buys.push(op.amount * part);
    }
    const s = portfolioSummary(a, txs);
    if (s.gain !== null && s.deposited) {
      gains.push(s.gain * part);
      deposited.push(s.deposited * part);
    } else if (s.cost > 0) {
      // Versé inconnu : plus-value des lignes (cours − prix d'achat).
      gains.push(accountGain(a) * part);
      deposited.push(s.cost * part);
    }
  }

  const totals = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, sum(v)])) as Record<SliceKind, number>;
  const precaution = totals.precaution;
  const invested = sum([totals.etf, totals.stock, totals.crypto, totals.cash, totals.other]);
  const total = sum([precaution, invested]);
  const allocation = (['etf', 'stock', 'crypto', 'cash', 'other', 'precaution'] as const)
    .map((kind) => ({ kind, value: totals[kind], share: share(totals[kind], total) }))
    .filter((s) => s.value > 0);

  const linesTotal = sum(lines.map((l) => l.value));
  const sortedLines = lines
    .map((l) => ({ ...l, value: round2(l.value), share: share(l.value, linesTotal) }))
    .sort((x, y) => y.value - x.value);

  const portfolioValue = sum([totals.etf, totals.stock, totals.crypto, totals.cash]);
  const buysTotal = sum(buys);
  const feesTotal = sum(fees);
  const gainTotal = sum(gains);
  const depositedTotal = sum(deposited);

  const regular = span.length >= 3 && activeMonths / span.length >= 0.75;
  const market = sum([totals.etf, totals.stock, totals.crypto]);
  let title: string;
  if (total === 0) title = 'Profil à découvrir';
  else if (invested === 0) title = 'Épargnant prudent';
  else if (regular) title = 'Investisseur régulier';
  else if (activeMonths > 0) title = 'Investisseur ponctuel';
  else title = 'Investisseur';

  const tags: string[] = [];
  if (market > 0) {
    if (share(totals.etf, market) >= 0.6) tags.push('Surtout des ETF');
    else if (share(totals.stock, market) >= 0.6) tags.push('Surtout des actions');
    else if (totals.etf > 0 && totals.stock > 0) tags.push('ETF et actions');
    if (totals.crypto > 0) tags.push('Un peu de crypto');
  }
  if (total > 0) {
    const risky = share(sum([totals.stock, totals.crypto]), total);
    if (share(precaution, total) >= 0.7) tags.push('Profil prudent');
    else if (risky >= 0.5) tags.push('Profil dynamique');
    else if (invested > 0) tags.push('Profil équilibré');
  }

  return {
    months,
    spanMonths: span.length,
    activeMonths,
    monthlyAverage,
    regular,
    total,
    invested,
    precaution,
    allocation,
    lines: sortedLines,
    idleCash: totals.cash,
    idleShare: share(totals.cash, portfolioValue),
    fees: buysTotal > 0 && feesTotal > 0 ? { amount: feesTotal, share: feesTotal / buysTotal } : null,
    gain: depositedTotal > 0 ? { amount: gainTotal, pct: gainTotal / depositedTotal } : null,
    title,
    tags,
  };
}

export interface BudgetHabits {
  /** Part des revenus gardée sur les 6 derniers mois complets, `null` sans revenus. */
  savingsRate: number | null;
  /** Dépenses moyennes par mois (6 derniers mois complets), `null` si inconnues. */
  monthlyExpenses: number | null;
  /** Nombre de mois de dépenses couverts par l'épargne de précaution. */
  safetyMonths: number | null;
}

export function budgetHabits(txs: readonly Transaction[], precaution: number, now: Month): BudgetHabits {
  const points = monthlyTrend(txs, addMonths(now, -1), 6).filter((p) => !p.empty && !p.partial);
  const income = sum(points.map((p) => p.income));
  const expenses = sum(points.map((p) => p.expenses));
  const monthlyExpenses = averageExpenses(txs, now, 6);
  return {
    savingsRate: income > 0 ? sum([income, -expenses]) / income : null,
    monthlyExpenses,
    safetyMonths: monthlyExpenses && monthlyExpenses > 0 ? precaution / monthlyExpenses : null,
  };
}

export type AdviceTone = 'good' | 'tip' | 'warn';

export interface Advice {
  id: string;
  tone: AdviceTone;
  title: string;
  text: string;
}

const eur = formatEURRound;
const pct = (n: number) => formatPct(Math.round(n * 100) / 100);
const addYears = (iso: string, years: number) => `${Number(iso.slice(0, 4)) + years}${iso.slice(4, 10)}`;
const frDate = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));

/**
 * Conseils automatiques, du plus important au plus encourageant.
 * Ce sont des repères généraux tirés des données de la personne, pas un conseil en investissement personnalisé.
 */
export function adviceFor(
  accounts: readonly Account[],
  profile: InvestorProfile,
  habits: BudgetHabits,
  today: string,
): Advice[] {
  const out: Advice[] = [];
  const market = sum(profile.allocation.filter((s) => s.kind === 'etf' || s.kind === 'stock' || s.kind === 'crypto').map((s) => s.value));

  // 1. Matelas de sécurité.
  if (habits.safetyMonths !== null) {
    const m = habits.safetyMonths;
    if (m < 3) {
      out.push({
        id: 'safety-low',
        tone: 'warn',
        title: 'Ton épargne de secours est courte',
        text: `Elle couvre ${m < 1 ? 'moins d’un mois' : `${Math.floor(m)} mois`} de dépenses. On conseille souvent 3 à 6 mois (${eur(3 * (habits.monthlyExpenses ?? 0))} à ${eur(6 * (habits.monthlyExpenses ?? 0))}) sur un livret disponible avant d'investir en bourse.`,
      });
    } else if (m > 12 && profile.invested < profile.precaution) {
      out.push({
        id: 'safety-high',
        tone: 'tip',
        title: 'Beaucoup d’argent dort sur tes livrets',
        text: `Ton épargne de secours couvre ${Math.floor(m)} mois de dépenses. Au-delà de 6 mois, le surplus pourrait travailler sur le long terme (par exemple un ETF Monde dans un PEA), si tu n'en as pas besoin avant 5 ans.`,
      });
    } else {
      out.push({
        id: 'safety-ok',
        tone: 'good',
        title: 'Ton matelas de sécurité est solide',
        text: `Ton épargne de secours couvre ${Math.floor(m)} mois de dépenses : tu peux investir sans craindre un imprévu.`,
      });
    }
  }

  // 2. Concentration sur une action.
  const top = profile.lines[0];
  if (top && top.kind === 'stock' && top.share >= 0.25) {
    out.push({
      id: 'concentration',
      tone: 'warn',
      title: `${top.name} pèse lourd`,
      text: `Cette action représente ${pct(top.share)} de tes placements en bourse. Si elle chute, tout ton portefeuille le sent. Les ETF répartissent le risque sur des centaines d'entreprises.`,
    });
  } else if (market > 0 && profile.allocation.every((s) => s.kind !== 'etf') && profile.lines.length < 5) {
    out.push({
      id: 'diversify',
      tone: 'tip',
      title: 'Peu de diversification',
      text: `Tu as ${profile.lines.length} ligne${profile.lines.length > 1 ? 's' : ''} et aucun ETF. Un ETF Monde achète d'un coup plus de 1 000 entreprises de nombreux pays.`,
    });
  }

  // 3. Crypto.
  const crypto = profile.allocation.find((s) => s.kind === 'crypto');
  if (crypto && market > 0 && crypto.value / sum([market, profile.precaution]) > 0.1) {
    out.push({
      id: 'crypto',
      tone: 'tip',
      title: 'La crypto prend de la place',
      text: `Elle fait ${pct(crypto.value / sum([market, profile.precaution]))} de ton épargne. Son cours peut perdre plus de la moitié en quelques mois : beaucoup d'investisseurs la limitent à 5 ou 10 %.`,
    });
  }

  // 4. Liquidités qui dorment.
  if (profile.idleShare > 0.1 && profile.idleCash >= 300) {
    out.push({
      id: 'idle-cash',
      tone: 'tip',
      title: 'Des liquidités attendent sur ton compte-titres',
      text: `${eur(profile.idleCash)} ne sont pas investis (${pct(profile.idleShare)} du compte). Ils ne rapportent rien tant qu'ils ne sont pas placés.`,
    });
  }

  // 5. Frais.
  if (profile.fees && profile.fees.share > 0.01) {
    out.push({
      id: 'fees',
      tone: 'tip',
      title: 'Tes frais d’achat sont élevés',
      text: `Tu as payé ${eur(profile.fees.amount)} de frais, soit ${pct(profile.fees.share)} de tes achats. Des achats moins nombreux mais plus gros, ou un courtier moins cher, les réduiraient.`,
    });
  }

  // 6. Régularité.
  if (profile.regular) {
    out.push({
      id: 'regular',
      tone: 'good',
      title: 'Tu investis régulièrement',
      text: `${profile.activeMonths} mois sur ${profile.spanMonths} avec un versement, ${eur(profile.monthlyAverage)} par mois en moyenne. Investir chaque mois lisse ton prix d'achat : tu achètes moins cher quand ça baisse.`,
    });
  } else if (profile.activeMonths > 0 && profile.spanMonths >= 3) {
    out.push({
      id: 'irregular',
      tone: 'tip',
      title: 'Tes versements sont irréguliers',
      text: `${profile.activeMonths} mois sur ${profile.spanMonths} avec un versement. Un virement automatique chaque mois, même petit, évite d'essayer de deviner le bon moment.`,
    });
  }

  // 7. Taux d'épargne.
  if (habits.savingsRate !== null) {
    if (habits.savingsRate >= 0.2) {
      out.push({
        id: 'savings-rate-good',
        tone: 'good',
        title: 'Bon taux d’épargne',
        text: `Tu gardes ${pct(habits.savingsRate)} de tes revenus en moyenne sur les derniers mois. Au-delà de 20 %, c'est excellent.`,
      });
    } else if (habits.savingsRate < 0.1) {
      out.push({
        id: 'savings-rate-low',
        tone: habits.savingsRate < 0 ? 'warn' : 'tip',
        title: habits.savingsRate < 0 ? 'Tu dépenses plus que tes revenus' : 'Tu mets peu de côté',
        text:
          habits.savingsRate < 0
            ? 'Sur les derniers mois, tes dépenses dépassent tes revenus. Regarde dans Budget les catégories qui ont le plus augmenté.'
            : `Tu gardes ${pct(habits.savingsRate)} de tes revenus. Viser 10 à 20 % aide à construire une épargne solide.`,
      });
    }
  }

  // 8. Repères PEA et Livret A.
  for (const a of accounts) {
    if (a.owner === 'partner') continue;
    if (/\bpea\b/i.test(a.name) && a.history?.length) {
      const first = [...a.history].sort((x, y) => x.date.localeCompare(y.date))[0]!.date;
      const fifth = addYears(first, 5);
      if (fifth > today) {
        out.push({
          id: `pea-5y-${a.id}`,
          tone: 'tip',
          title: `${a.name} : la règle des 5 ans`,
          text: `Avant 5 ans, un retrait clôture le PEA (sauf exceptions) et les gains sont imposés. Tes relevés remontent au ${frDate(first)} : s'il a été ouvert ce jour-là, il aura 5 ans le ${frDate(fifth)}.`,
        });
      }
      const s = portfolioSummary(a);
      if (s.deposited !== null && s.deposited >= PEA_DEPOSIT_CAP * 0.9) {
        out.push({
          id: `pea-cap-${a.id}`,
          tone: 'tip',
          title: `${a.name} : bientôt le plafond`,
          text: `Tu as versé ${eur(s.deposited)} sur les ${eur(PEA_DEPOSIT_CAP)} autorisés. Au-delà, il faudra un autre support (assurance-vie, compte-titres).`,
        });
      }
    }
    if (/livret a\b/i.test(a.name) && !isPortfolio(a) && (a.value ?? 0) >= LIVRET_A_CAP) {
      out.push({
        id: `livret-cap-${a.id}`,
        tone: 'tip',
        title: `${a.name} au plafond`,
        text: `Le plafond de versement est de ${eur(LIVRET_A_CAP)} (les intérêts peuvent le dépasser). Les nouveaux versements devront aller ailleurs, par exemple sur un LDDS.`,
      });
    }
  }

  const order: Record<AdviceTone, number> = { warn: 0, tip: 1, good: 2 };
  return out.sort((x, y) => order[x.tone] - order[y.tone]);
}

/**
 * Valeur future avec des versements mensuels et un rendement annuel moyen constant (intérêts composés chaque mois).
 * Pure hypothèse : les marchés ne montent pas en ligne droite.
 */
export function projectValue(start: number, monthly: number, annualRate: number, years: number): number {
  const n = Math.round(years * 12);
  if (annualRate === 0) return round2(start + monthly * n);
  const r = (1 + annualRate) ** (1 / 12) - 1;
  const growth = (1 + r) ** n;
  return round2(start * growth + (monthly * (growth - 1)) / r);
}


/**
 * Résumé du portefeuille envoyé à l'assistant (seulement si la personne l'accepte) :
 * des montants et des noms de titres, jamais de nom de personne ni de numéro de compte.
 */
export function portfolioContext(accounts: readonly Account[], profile: InvestorProfile, habits: BudgetHabits): string {
  const lines: string[] = [];
  lines.push(`Profil : ${profile.title}${profile.tags.length ? ` (${profile.tags.join(', ')})` : ''}.`);
  lines.push(`Épargne totale : ${eur(profile.total)}, dont ${eur(profile.precaution)} d'épargne de précaution et ${eur(profile.invested)} placés.`);
  if (profile.allocation.length) {
    lines.push(`Répartition : ${profile.allocation.map((s) => `${SLICE_LABEL[s.kind]} ${pct(s.share)}`).join(', ')}.`);
  }
  if (profile.spanMonths) {
    lines.push(`Versements : ${eur(profile.monthlyAverage)} par mois en moyenne, ${profile.activeMonths} mois sur ${profile.spanMonths}.`);
  }
  if (profile.gain) lines.push(`Plus-value : ${profile.gain.amount >= 0 ? '+' : ''}${eur(profile.gain.amount)} (${pct(profile.gain.pct)}).`);
  if (habits.savingsRate !== null) lines.push(`Taux d'épargne (6 derniers mois) : ${pct(habits.savingsRate)}.`);
  if (habits.safetyMonths !== null) lines.push(`Épargne de secours : ${Math.floor(habits.safetyMonths)} mois de dépenses.`);
  for (const { a, part } of mine(accounts)) {
    if (!a.holdings?.length) continue;
    lines.push(`Compte ${a.name}${part < 1 ? ' (joint, moitié comptée)' : ''} :`);
    for (const h of a.holdings) {
      const value = holdingValue(h);
      const cost = h.quantity * h.costPrice;
      const g = cost > 0 ? ` (${value >= cost ? '+' : ''}${pct(value / cost - 1)} vs prix d'achat)` : '';
      lines.push(`- ${h.name}${h.ticker ? ` [${h.ticker}]` : ''}, ${ASSET_LABEL[assetKind(h)]} : ${eur(value)}${g}`);
    }
    if (a.cash) lines.push(`- Liquidités : ${eur(a.cash)}`);
  }
  return lines.join('\n');
}
