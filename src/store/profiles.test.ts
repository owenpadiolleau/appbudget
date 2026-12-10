import { describe, expect, it } from 'vitest';
import { activeProfile, addProfile, dataKey, defaultIndex, removeProfile, renameProfile, switchProfile } from './profiles';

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
