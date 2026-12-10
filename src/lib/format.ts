const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const eurRound = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });

/** 1 234,56 € */
// La police n'a pas d'espace fine insécable (U+202F) : on la remplace par une espace insécable classique.
const fix = (s: string) => s.replace(/\u202f/g, '\u00a0');

export const formatEUR = (n: number): string => fix(eur.format(n));
/** 1 235 € (sans centimes, pour les gros chiffres) */
export const formatEURRound = (n: number): string => fix(eurRound.format(n));
/** +612,00 € / −38,50 € */
export const formatSigned = (n: number): string => (n > 0 ? '+' : n < 0 ? '−' : '') + formatEUR(Math.abs(n));
/** 8,4 % ; « — » si la valeur n'existe pas */
export const formatPct = (n: number | null): string => (n === null ? '—' : fix(pct.format(n)));
