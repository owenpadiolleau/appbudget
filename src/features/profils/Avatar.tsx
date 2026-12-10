import type { Profile } from '../../store/profiles';

/** Pastille ronde : la photo du profil, sinon son emoji, sinon son initiale. */
export function Avatar({ profile, size = 40 }: { profile: Pick<Profile, 'name' | 'tone' | 'emoji' | 'photo'>; size?: number }) {
  const color = `var(--tone-${profile.tone})`;
  if (profile.photo) {
    return <img src={profile.photo} alt="" aria-hidden="true" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold"
      style={{
        width: size,
        height: size,
        fontSize: profile.emoji ? size * 0.55 : size * 0.42,
        background: `color-mix(in srgb, ${color} 16%, var(--surface))`,
        color,
      }}
    >
      {profile.emoji ?? (profile.name.charAt(0).toUpperCase() || '?')}
    </span>
  );
}
