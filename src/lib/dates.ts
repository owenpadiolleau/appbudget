const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const dayFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const toLocalISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** « Décembre 2026 » */
export const formatMonth = (month: string): string => capitalize(monthFmt.format(new Date(`${month}-15T12:00:00`)));

/** « Aujourd'hui », « Hier » ou « 3 déc. » */
export function formatDay(isoDate: string, now: Date = new Date()): string {
  const today = toLocalISO(now);
  const yesterday = toLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  if (isoDate === today) return "Aujourd'hui";
  if (isoDate === yesterday) return 'Hier';
  return dayFmt.format(new Date(`${isoDate}T12:00:00`));
}

/** « 3 déc » : date courte, sans « Aujourd'hui » ni point final. */
export const shortDate = (isoDate: string): string => dayFmt.format(new Date(`${isoDate}T12:00:00`)).replace(/\.$/, '');

const monthOnly = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
const monthShort = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

/** « novembre » */
export const monthName = (month: string): string => monthOnly.format(new Date(`${month}-15T12:00:00`));

/** « nov. » */
export const monthAbbr = (month: string): string => monthShort.format(new Date(`${month}-15T12:00:00`));

/** « en novembre » / « en avril » → « d'avril » pour les comparaisons : « vs avril ». */
export const ofMonth = (month: string): string => {
  const m = monthName(month);
  return /^[aeiou]/.test(m) ? `d'${m}` : `de ${m}`;
};
