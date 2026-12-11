import { useEffect, useState, type ReactNode } from 'react';
import { LAUNCH_MS, finishLaunch, startLaunch } from '../../lib/launch';
import { applyTheme } from '../../lib/theme';

/** Barre d'état raccord avec le splash (iPhone), puis retour à la couleur du thème. */
const setBarColor = (color: string) => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);

/**
 * Ouverture de l'app, comme les applis bancaires : le logo s'anime sur fond sombre,
 * puis l'écran suivant (bienvenue, verrouillage, accueil) s'ouvre en cercle. Toucher ou une touche : on passe.
 */
export function LaunchIntro({ children }: { children: ReactNode }) {
  const [playing, setPlaying] = useState(startLaunch);

  useEffect(() => {
    if (!playing) return;
    const hero = getComputedStyle(document.documentElement).getPropertyValue('--hero').trim();
    if (hero) setBarColor(hero);
    const end = () => {
      finishLaunch();
      applyTheme();
      setPlaying(false);
    };
    const id = setTimeout(end, LAUNCH_MS);
    window.addEventListener('pointerdown', end, { once: true });
    window.addEventListener('keydown', end, { once: true });
    return () => {
      clearTimeout(id);
      window.removeEventListener('pointerdown', end);
      window.removeEventListener('keydown', end);
    };
  }, [playing]);

  // L'arbre reste le même avant et après : l'écran déjà affiché n'est pas recréé (sinon il « reclignote »).
  return (
    <>
      {playing && (
        <div className="splash fixed inset-0 flex flex-col items-center justify-center gap-5 bg-hero" aria-hidden="true">
          <svg viewBox="0 0 64 64" width={132} height={132} className="splash-ring">
            <circle cx="32" cy="32" r="16" fill="none" stroke="var(--logo-track)" strokeWidth="7" />
            <circle
              className="splash-arc"
              cx="32"
              cy="32"
              r="16"
              fill="none"
              stroke="var(--logo-arc)"
              strokeWidth="7"
              strokeLinecap="round"
              transform="rotate(-90 32 32)"
            />
          </svg>
          <p className="flex flex-col items-center gap-1 text-center">
            <span className="splash-w1 text-[30px] font-extrabold tracking-tight text-hero-ink">Budget</span>
            <span className="splash-w2 text-[16px] font-semibold text-hero-muted">&amp; Patrimoine</span>
          </p>
        </div>
      )}
      <div className={playing ? 'launch-reveal relative min-h-dvh bg-bg' : 'contents'}>{children}</div>
    </>
  );
}

/** Petit logo (écran de connexion). */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--hero)" />
      <circle cx="32" cy="32" r="16" fill="none" stroke="var(--logo-track)" strokeWidth="7" />
      <path d="M32 16a16 16 0 0 1 15.2 21" fill="none" stroke="var(--logo-arc)" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}
