import type { AppData } from './types';

/**
 * Sauvegarde de toutes les données d'un profil dans un fichier, chiffré par un mot de passe
 * (AES-GCM, clé dérivée par PBKDF2). Rien ne passe par un serveur : le fichier va où l'utilisateur veut.
 */

const APP = 'budget-patrimoine';
const ITERATIONS = 250_000;

export const backupFileName = (now: Date = new Date()): string => `budget-sauvegarde-${now.toISOString().slice(0, 10)}.json`;

/** Sauvegarde en clair (sans mot de passe). */
export function serializeBackup(data: AppData, now: Date = new Date()): string {
  return JSON.stringify({ app: APP, exportedAt: now.toISOString(), data }, null, 2);
}

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Sauvegarde chiffrée : illisible sans le mot de passe. */
export async function encryptBackup(data: AppData, password: string, now: Date = new Date()): Promise<string> {
  if (password.length < 6) throw new Error('Choisis un mot de passe d’au moins 6 caractères.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const plain = new TextEncoder().encode(JSON.stringify(data));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return JSON.stringify({ app: APP, exportedAt: now.toISOString(), encrypted: true, salt: toB64(salt), iv: toB64(iv), payload: toB64(cipher) });
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const NOT_A_BACKUP = 'Ce fichier n’est pas une sauvegarde de l’app.';

/** La sauvegarde demande-t-elle un mot de passe ? */
export function isEncryptedBackup(text: string): boolean {
  try {
    const raw: unknown = JSON.parse(text);
    return isObject(raw) && raw.encrypted === true;
  } catch {
    return false;
  }
}

function validate(data: unknown): AppData {
  if (
    !isObject(data) ||
    data.version !== 1 ||
    !Array.isArray(data.transactions) ||
    !Array.isArray(data.accounts) ||
    typeof data.checkingStartBalance !== 'number'
  ) {
    throw new Error(NOT_A_BACKUP);
  }
  return { ...(data as unknown as AppData), mode: data.mode === 'demo' ? 'demo' : 'real' };
}

/** Relit une sauvegarde en clair ; lève une erreur lisible si le fichier n'en est pas une. */
export function parseBackup(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  return validate(isObject(raw) && isObject(raw.data) ? raw.data : raw);
}

/** Relit une sauvegarde, chiffrée ou non. */
export async function readBackup(text: string, password?: string): Promise<AppData> {
  if (!isEncryptedBackup(text)) return parseBackup(text);
  if (!password) throw new Error('Cette sauvegarde est protégée : entre son mot de passe.');
  const raw = JSON.parse(text) as Record<string, string>;
  try {
    const key = await deriveKey(password, fromB64(raw.salt ?? ''));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(raw.iv ?? '') as BufferSource }, key, fromB64(raw.payload ?? '') as BufferSource);
    return validate(JSON.parse(new TextDecoder().decode(plain)));
  } catch (e) {
    if (e instanceof Error && e.message === NOT_A_BACKUP) throw e;
    throw new Error('Mot de passe incorrect.');
  }
}

/** Faut-il rappeler de sauvegarder ? (jamais fait, ou plus d'un mois, dès qu'il y a de vraies données) */
export function backupDue(data: AppData, now: Date = new Date()): boolean {
  if (data.mode === 'demo' || data.transactions.length < 10) return false;
  if (!data.lastBackupAt) return true;
  return now.getTime() - Date.parse(data.lastBackupAt) > 30 * 86_400_000;
}
