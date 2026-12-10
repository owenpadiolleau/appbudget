/** Tous les calculs passent par les centimes pour éviter les erreurs d'arrondi (0,1 + 0,2). */
export const toCents = (euros: number): number => Math.round(euros * 100);
export const fromCents = (cents: number): number => cents / 100;

/** Somme exacte au centime. */
export const sum = (values: readonly number[]): number =>
  fromCents(values.reduce((acc, v) => acc + toCents(v), 0));

export const round2 = (n: number): number => fromCents(toCents(n));
