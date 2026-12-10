import type { Month } from './types';

export const monthOf = (isoDate: string): Month => isoDate.slice(0, 7);

const parse = (m: Month): [number, number] => {
  const [y, mo] = m.split('-').map(Number);
  return [y ?? 0, mo ?? 1];
};

export const addMonths = (m: Month, delta: number): Month => {
  const [y, mo] = parse(m);
  const index = y * 12 + (mo - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
};

/** Nombre de mois de `from` à `to` inclus (0 si `to` < `from`). */
export const monthsInclusive = (from: Month, to: Month): number => {
  const [y1, m1] = parse(from);
  const [y2, m2] = parse(to);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) + 1);
};

export const daysInMonth = (m: Month): number => {
  const [y, mo] = parse(m);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
};

export const currentMonth = (now: Date = new Date()): Month =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
