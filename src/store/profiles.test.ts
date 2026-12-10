import { describe, expect, it } from 'vitest';
import { activeProfile, addProfile, dataKey, defaultIndex, firstEmoji, isFreshIndex, removeProfile, renameProfile, setupProfiles, switchProfile, updateProfile } from './profiles';

describe('profils', () => {
  it('garde la clé historique pour le premier profil', () => {
    expect(dataKey('default')).toBe('app-data');
    expect(dataKey('abc')).toBe('app-data:abc');
  });
  it('ajoute un profil actif avec une autre couleur', () => {
    const i = addProfile(defaultIndex(), '  Maya ', 'm');
    expect(activeProfile(i)).toEqual({ id: 'm', name: 'Maya', tone: 'violet' });
    expect(() => addProfile(i, '   ', 'x')).toThrow();
  });
  it('renomme, change et supprime sans jamais vider la liste', () => {
    let i = addProfile(defaultIndex(), 'Maya', 'm');
    i = renameProfile(i, 'default', 'Owen');
    i = switchProfile(i, 'default');
    expect(activeProfile(i).name).toBe('Owen');
    i = removeProfile(i, 'default');
    expect(i.activeId).toBe('m');
    expect(removeProfile(i, 'm')).toBe(i);
  });
});

describe('parcours de départ', () => {
  it('reconnaît un premier lancement', () => {
    expect(isFreshIndex(defaultIndex())).toBe(true);
    expect(isFreshIndex(renameProfile(defaultIndex(), 'default', 'Owen'))).toBe(false);
  });
  it('crée les profils, le premier reprend le profil par défaut', () => {
    let n = 0;
    const i = setupProfiles([{ name: 'Owen', emoji: '🦊' }, { name: ' ' }, { name: 'Maya', emoji: '🐼' }], () => `p${n++}`);
    expect(i.profiles.map((p) => [p.id, p.name, p.emoji])).toEqual([['default', 'Owen', '🦊'], ['p0', 'Maya', '🐼']]);
    expect(i.activeId).toBe('default');
    expect(() => setupProfiles([{ name: '' }], () => 'x')).toThrow();
  });
  it('change l’avatar sans perdre le nom', () => {
    const i = updateProfile(defaultIndex(), 'default', { emoji: '🐻', name: '  ' });
    expect(activeProfile(i)).toMatchObject({ name: 'Moi', emoji: '🐻' });
  });
  it('garde une photo, la retire, et accepte n’importe quel emoji', () => {
    let i = addProfile(defaultIndex(), 'Maya', 'm', { photo: 'data:image/jpeg;base64,xx', emoji: '🐼' });
    expect(i.profiles[1]).toMatchObject({ photo: 'data:image/jpeg;base64,xx', emoji: '🐼' });
    i = updateProfile(i, 'm', { photo: undefined });
    expect(i.profiles[1]!.photo).toBeUndefined();
    expect('photo' in i.profiles[1]!).toBe(false);
    expect(i.profiles[1]!.emoji).toBe('🐼');
    expect(firstEmoji('  🧑‍🚀 salut')).toBe('🧑‍🚀');
    expect(firstEmoji('🇫🇷')).toBe('🇫🇷');
    expect(firstEmoji('abc')).toBeUndefined();
    expect(isFreshIndex({ ...defaultIndex(), profiles: [{ ...defaultIndex().profiles[0]!, photo: 'x' }] })).toBe(false);
  });
});
