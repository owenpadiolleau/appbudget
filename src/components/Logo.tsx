/**
 * Marque « repère » : un point dans un anneau ouvert (« tu es ici »).
 * L'anneau reprend l'anneau de budget de l'app. Couleurs = tokens, donc clair et sombre suivent.
 */
export function LogoMark({ size = 32, tile = false }: { size?: number; tile?: boolean }) {
  const ring = tile ? 'var(--accent-ink)' : 'var(--accent)';
  const dot = tile ? 'var(--accent-ink)' : 'var(--ink)';
  const mark = (
    <svg width={tile ? size * 0.62 : size} height={tile ? size * 0.62 : size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 10a22 22 0 1 1-20.9 28.8" fill="none" stroke={ring} strokeWidth="8" strokeLinecap="round" />
      <circle cx="32" cy="32" r="8" fill={dot} />
    </svg>
  );
  if (!tile) return mark;
  return (
    <span className="flex shrink-0 items-center justify-center bg-accent" style={{ width: size, height: size, borderRadius: size * 0.24 }}>
      {mark}
    </span>
  );
}

/** Logo complet : symbole + nom, toujours en minuscules et avec l'accent. */
export function Logo({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap: size * 0.3 }} role="img" aria-label="repère">
      <LogoMark size={size} />
      <span aria-hidden="true" className="font-display font-bold tracking-tight text-ink" style={{ fontSize: size * 0.9, lineHeight: 1 }}>
        repère
      </span>
    </span>
  );
}
