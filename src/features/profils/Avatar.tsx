import type { Profile } from '../../store/profiles';

/** Pastille ronde avec l'initiale du profil. */
export function Avatar({ profile, size = 40 }: { profile: Profile; size?: number }) {
  const color = `var(--tone-${profile.tone})`;
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `color-mix(in srgb, ${color} 16%, var(--surface))`, color }}
    >
      {profile.name.charAt(0).toUpperCase()}
    </span>
  );
}
