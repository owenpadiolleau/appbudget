import { describe, expect, it } from 'vitest';
import { backupFileName, parseBackup, serializeBackup } from './backup';
import { emptyData } from './types';

describe('sauvegarde JSON', () => {
  it('fait un aller-retour sans perte', () => {
    const data = { ...emptyData(120), rules: [{ key: 'ACME', type: 'income' as const, category: 'salaire' }] };
    expect(parseBackup(serializeBackup(data))).toEqual(data);
  });
  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(() => parseBackup('{"foo":1}')).toThrow(/sauvegarde/);
    expect(() => parseBackup('pas du json')).toThrow(/sauvegarde/);
  });
  it('nomme le fichier avec la date', () => {
    expect(backupFileName(new Date('2026-12-10T12:00:00Z'))).toBe('budget-sauvegarde-2026-12-10.json');
  });
});
