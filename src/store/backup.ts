import type { AppData } from './types';

/** Sauvegarde de toutes les données dans un fichier JSON (à garder dans ses fichiers, Drive…). */
export function serializeBackup(data: AppData, now: Date = new Date()): string {
  return JSON.stringify({ app: 'budget-patrimoine', exportedAt: now.toISOString(), data }, null, 2);
}

export const backupFileName = (now: Date = new Date()): string => `budget-sauvegarde-${now.toISOString().slice(0, 10)}.json`;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Relit une sauvegarde ; lève une erreur lisible si le fichier n'en est pas une. */
export function parseBackup(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Ce fichier n’est pas une sauvegarde de l’app.');
  }
  const data = isObject(raw) && isObject(raw.data) ? raw.data : raw;
  if (
    !isObject(data) ||
    data.version !== 1 ||
    !Array.isArray(data.transactions) ||
    !Array.isArray(data.accounts) ||
    typeof data.checkingStartBalance !== 'number'
  ) {
    throw new Error('Ce fichier n’est pas une sauvegarde de l’app.');
  }
  return { ...(data as unknown as AppData), mode: data.mode === 'demo' ? 'demo' : 'real' };
}
