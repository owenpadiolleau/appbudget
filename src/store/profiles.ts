import type { ProfileLock } from '../lib/lock';

/** Profils d'utilisateurs sur un même appareil : chacun a ses propres données. */
export interface Profile {
  id: string;
  name: string;
  /** Teinte de la pastille (clé d'une couleur du design system). */
  tone: string;
  /** Avatar choisi (emoji). Sans emoji, la pastille montre l'initiale. */
  emoji?: string;
  /** Photo de profil (image JPEG réduite, en data URL). Prioritaire sur l'emoji. */
  photo?: string;
  /** Verrou de l'écran (code, et biométrie de cet appareil). Jamais dans les sauvegardes. */
  lock?: ProfileLock;
}

/** Apparence d'un profil : emoji et/ou photo. */
export interface ProfileLook {
  emoji?: string;
  photo?: string;
}

const lookOf = (look: ProfileLook | undefined): ProfileLook => ({
  ...(look?.emoji ? { emoji: look.emoji } : {}),
  ...(look?.photo ? { photo: look.photo } : {}),
});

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
export function addProfile(index: ProfileIndex, name: string, id: string, look?: ProfileLook): ProfileIndex {
  const clean = name.trim().slice(0, 24);
  if (!clean) throw new Error('Donne un prénom au profil.');
  const used = new Set(index.profiles.map((p) => p.tone));
  const tone = PROFILE_TONES.find((t) => !used.has(t)) ?? PROFILE_TONES[index.profiles.length % PROFILE_TONES.length]!;
  return { profiles: [...index.profiles, { id, name: clean, tone, ...lookOf(look) }], activeId: id };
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

export const PROFILE_EMOJIS = ['🦊', '🐻', '🐼', '🐨', '🦁', '🐯', '🐸', '🐙', '🦄', '🐢', '🌻', '🚀'] as const;

/** Premier lancement : le profil par défaut n'a pas encore été personnalisé. */
export const isFreshIndex = (index: ProfileIndex): boolean =>
  index.profiles.length === 1 && index.profiles[0]!.id === DEFAULT_PROFILE_ID && index.profiles[0]!.name === 'Moi' && !index.profiles[0]!.emoji && !index.profiles[0]!.photo;

/** Crée les profils du parcours de départ : le premier reprend le profil par défaut (et ses éventuelles données). */
export function setupProfiles(people: readonly ({ name: string } & ProfileLook)[], newId: () => string): ProfileIndex {
  const valid = people.map((p) => ({ ...p, name: p.name.trim().slice(0, 24) })).filter((p) => p.name);
  if (valid.length === 0) throw new Error('Ajoute au moins un profil.');
  const profiles = valid.map((p, i) => ({
    id: i === 0 ? DEFAULT_PROFILE_ID : newId(),
    name: p.name,
    tone: PROFILE_TONES[i % PROFILE_TONES.length]!,
    ...lookOf(p),
  }));
  return { profiles, activeId: DEFAULT_PROFILE_ID };
}

/** Change le prénom et/ou l'apparence (`photo: undefined` retire la photo). */
export function updateProfile(index: ProfileIndex, id: string, patch: { name?: string } & ProfileLook): ProfileIndex {
  return {
    ...index,
    profiles: index.profiles.map((p) => {
      if (p.id !== id) return p;
      const { photo: _old, emoji: _e, ...rest } = p;
      const look = lookOf({ emoji: 'emoji' in patch ? patch.emoji : p.emoji, photo: 'photo' in patch ? patch.photo : p.photo });
      return { ...rest, ...look, name: (patch.name ?? p.name).trim().slice(0, 24) || p.name };
    }),
  };
}

/** Premier emoji d'un texte saisi (clavier emoji du téléphone), sinon `undefined`. */
export function firstEmoji(text: string): string | undefined {
  const segments = typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(text.trim()), (x) => x.segment) : Array.from(text.trim());
  return segments.find((g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g));
}

export const switchProfile = (index: ProfileIndex, id: string): ProfileIndex =>
  index.profiles.some((p) => p.id === id) ? { ...index, activeId: id } : index;

/** Active, modifie ou retire (`undefined`) le verrou d'un profil. */
export function setProfileLock(index: ProfileIndex, id: string, lock: ProfileLock | undefined): ProfileIndex {
  return {
    ...index,
    profiles: index.profiles.map((p) => {
      if (p.id !== id) return p;
      const { lock: _old, ...rest } = p;
      return lock ? { ...rest, lock } : rest;
    }),
  };
}

/** Prénom pour les salutations : « Marie-Charlotte Durand » → « Marie-Charlotte ». */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;
