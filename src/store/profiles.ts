/** Profils d'utilisateurs sur un même appareil : chacun a ses propres données. */
export interface Profile {
  id: string;
  name: string;
  /** Teinte de la pastille (clé d'une couleur du design system). */
  tone: string;
}

export interface ProfileIndex {
  profiles: Profile[];
  activeId: string;
}

/** Le profil historique garde la clé de stockage d'avant les profils (aucune migration). */
export const DEFAULT_PROFILE_ID = 'default';

export const PROFILE_TONES = ['teal', 'violet', 'pink', 'orange', 'blue', 'amber'] as const;

export const defaultIndex = (): ProfileIndex => ({
  profiles: [{ id: DEFAULT_PROFILE_ID, name: 'Moi', tone: 'teal' }],
  activeId: DEFAULT_PROFILE_ID,
});

export const dataKey = (profileId: string): string => (profileId === DEFAULT_PROFILE_ID ? 'app-data' : `app-data:${profileId}`);

export const activeProfile = (index: ProfileIndex): Profile =>
  index.profiles.find((p) => p.id === index.activeId) ?? index.profiles[0]!;

/** Ajoute un profil (nom nettoyé) et le rend actif. */
export function addProfile(index: ProfileIndex, name: string, id: string): ProfileIndex {
  const clean = name.trim().slice(0, 24);
  if (!clean) throw new Error('Donne un prénom au profil.');
  const used = new Set(index.profiles.map((p) => p.tone));
  const tone = PROFILE_TONES.find((t) => !used.has(t)) ?? PROFILE_TONES[index.profiles.length % PROFILE_TONES.length]!;
  return { profiles: [...index.profiles, { id, name: clean, tone }], activeId: id };
}

export function renameProfile(index: ProfileIndex, id: string, name: string): ProfileIndex {
  const clean = name.trim().slice(0, 24);
  if (!clean) return index;
  return { ...index, profiles: index.profiles.map((p) => (p.id === id ? { ...p, name: clean } : p)) };
}

/** Supprime un profil (jamais le dernier). Si c'était l'actif, on passe au premier restant. */
export function removeProfile(index: ProfileIndex, id: string): ProfileIndex {
  if (index.profiles.length <= 1) return index;
  const profiles = index.profiles.filter((p) => p.id !== id);
  return { profiles, activeId: index.activeId === id ? profiles[0]!.id : index.activeId };
}

export const switchProfile = (index: ProfileIndex, id: string): ProfileIndex =>
  index.profiles.some((p) => p.id === id) ? { ...index, activeId: id } : index;
