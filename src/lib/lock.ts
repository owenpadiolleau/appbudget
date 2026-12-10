/**
 * Verrouillage d'un profil : code à 4 chiffres (haché, jamais stocké en clair) et, en option,
 * Face ID / Touch ID / empreinte / Windows Hello via WebAuthn (passkey de l'appareil).
 * C'est un verrou d'écran, comme dans une appli bancaire : il protège contre quelqu'un qui prend le téléphone.
 */

export interface ProfileLock {
  /** Empreinte PBKDF2 du code (base64). */
  pinHash: string;
  salt: string;
  /** Identifiant de la passkey de cet appareil (base64url) si la biométrie est activée. */
  credentialId?: string;
}

export const PIN_LENGTH = 4;
const ITERATIONS = 150_000;

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hash(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' }, key, 256);
  return toB64(new Uint8Array(bits));
}

export const isValidPin = (pin: string): boolean => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);

export async function createLock(pin: string): Promise<ProfileLock> {
  if (!isValidPin(pin)) throw new Error(`Le code doit faire ${PIN_LENGTH} chiffres.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { pinHash: await hash(pin, salt), salt: toB64(salt) };
}

export async function checkPin(lock: ProfileLock, pin: string): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  return (await hash(pin, fromB64(lock.salt))) === lock.pinHash;
}

/* ---------- Biométrie (WebAuthn, sans serveur) ---------- */

export async function biometricAvailable(): Promise<boolean> {
  try {
    return typeof PublicKeyCredential !== 'undefined' && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/** Nom de la biométrie selon l'appareil, pour les libellés. */
export function biometricName(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  if (/iPhone|iPad|iPod/.test(ua)) return 'Face ID / Touch ID';
  if (/Macintosh/.test(ua)) return 'Touch ID';
  if (/Windows/.test(ua)) return 'Windows Hello';
  if (/Android/.test(ua)) return 'empreinte / visage';
  return 'la biométrie';
}

const b64url = (bytes: ArrayBuffer) => toB64(new Uint8Array(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

/** Enregistre une passkey sur cet appareil pour ce profil ; renvoie son identifiant. */
export async function registerBiometric(profileName: string): Promise<string> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Budget & Patrimoine', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: profileName, displayName: profileName },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Activation annulée.');
  return b64url(cred.rawId);
}

/** Demande Face ID / empreinte ; `true` si l'utilisateur est bien reconnu par l'appareil. */
export async function verifyBiometric(credentialId: string): Promise<boolean> {
  try {
    const res = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: fromB64url(credentialId) as BufferSource }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    return res !== null;
  } catch {
    return false;
  }
}
