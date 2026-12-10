import type { ProfileLook } from './profiles';
import type { AppData } from './types';

/** Le profil voyage avec ses données : prénom et avatar sont recréés sur un nouvel appareil. */
export type BackupProfile = { name: string } & ProfileLook;
export interface BackupContent {
  data: AppData;
  profile?: BackupProfile;
}

/**
 * Sauvegarde de toutes les données d'un profil dans un fichier, chiffré par un mot de passe
 * (AES-GCM, clé dérivée par PBKDF2). Rien ne passe par un serveur : le fichier va où l'utilisateur veut.
 */

const APP = 'budget-patrimoine';
const ITERATIONS = 250_000;

export function backupFileName(now: Date = new Date(), name?: string): string {
  const slug = (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `budget-${slug ? `${slug}-` : ''}sauvegarde-${now.toISOString().slice(0, 10)}.json`;
}

/** Sauvegarde en clair (sans mot de passe). */
export function serializeBackup(data: AppData, now: Date = new Date(), profile?: BackupProfile): string {
  return JSON.stringify({ app: APP, exportedAt: now.toISOString(), ...(profile ? { profile } : {}), data }, null, 2);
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
export async function encryptBackup(data: AppData, password: string, now: Date = new Date(), profile?: BackupProfile): Promise<string> {
  if (password.length < 6) throw new Error('Choisis un mot de passe d’au moins 6 caractères.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const plain = new TextEncoder().encode(JSON.stringify(profile ? { profile, data } : data));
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

function profileOf(raw: unknown): BackupProfile | undefined {
  if (!isObject(raw) || typeof raw.name !== 'string' || !raw.name.trim()) return undefined;
  return {
    name: raw.name.trim().slice(0, 24),
    ...(typeof raw.emoji === 'string' && raw.emoji ? { emoji: raw.emoji.slice(0, 16) } : {}),
    ...(typeof raw.photo === 'string' && raw.photo.startsWith('data:image/') ? { photo: raw.photo } : {}),
  };
}

/** Contenu : `{ data, profile }` (nouveau format) ou directement les données (anciennes sauvegardes). */
function contentOf(raw: unknown): BackupContent {
  if (isObject(raw) && isObject(raw.data)) {
    const profile = profileOf(raw.profile);
    return { data: validate(raw.data), ...(profile ? { profile } : {}) };
  }
  return { data: validate(raw) };
}

function parseContent(text: string): BackupContent {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  return contentOf(raw);
}

/** Relit une sauvegarde en clair ; lève une erreur lisible si le fichier n'en est pas une. */
export function parseBackup(text: string): AppData {
  return parseContent(text).data;
}

/** Relit une sauvegarde, chiffrée ou non. */
export async function readBackup(text: string, password?: string): Promise<AppData> {
  return (await readBackupContent(text, password)).data;
}

/** Relit une sauvegarde avec le profil qu'elle contient (s'il y en a un). */
export async function readBackupContent(text: string, password?: string): Promise<BackupContent> {
  if (!isEncryptedBackup(text)) return parseContent(text);
  if (!password) throw new Error('Cette sauvegarde est protégée : entre son mot de passe.');
  const raw = JSON.parse(text) as Record<string, string>;
  try {
    const key = await deriveKey(password, fromB64(raw.salt ?? ''));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(raw.iv ?? '') as BufferSource }, key, fromB64(raw.payload ?? '') as BufferSource);
    return contentOf(JSON.parse(new TextDecoder().decode(plain)));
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
