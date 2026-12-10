/**
 * Animation de lancement : jouée une seule fois par ouverture de l'app.
 * Les écrans qui suivent (verrouillage) attendent sa fin, par exemple pour proposer Face ID.
 */
export const LAUNCH_MS = 2300;

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let started = 0;
let done = false;
let resolveDone: () => void = () => undefined;
const donePromise = new Promise<void>((r) => (resolveDone = r));

/** Démarre l'animation ; renvoie false si elle ne doit pas jouer (déjà jouée, mouvement réduit). */
export function startLaunch(): boolean {
  if (done) return false;
  if (started) return true; // second appel (StrictMode) : même lancement
  if (reduced()) {
    finishLaunch();
    return false;
  }
  started = Date.now();
  return true;
}

export function finishLaunch(): void {
  if (done) return;
  done = true;
  resolveDone();
}

export const launchDone = (): Promise<void> => donePromise;

/** Pendant le lancement : décalage pour que le contenu arrive après l'ouverture (ms depuis le début). */
export function cascadeDelay(atMs: number): number {
  if (done || !started) return Math.max(0, atMs - 1900);
  return Math.max(0, atMs - (Date.now() - started));
}
