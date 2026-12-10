import { describe, expect, it } from 'vitest';
import { backupDue, backupFileName, encryptBackup, isEncryptedBackup, parseBackup, readBackup, serializeBackup } from './backup';
import { emptyData } from './types';

describe('sauvegarde', () => {
  const data = { ...emptyData(120), rules: [{ key: 'ACME', type: 'income' as const, category: 'salaire' }] };

  it('fait un aller-retour sans perte', async () => {
    expect(parseBackup(serializeBackup(data))).toEqual(data);
    expect(await readBackup(serializeBackup(data))).toEqual(data);
  });
  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(() => parseBackup('{"foo":1}')).toThrow(/sauvegarde/);
    expect(() => parseBackup('pas du json')).toThrow(/sauvegarde/);
  });
  it('chiffre avec un mot de passe : illisible sans lui', async () => {
    const text = await encryptBackup(data, 'secret123');
    expect(isEncryptedBackup(text)).toBe(true);
    expect(text).not.toContain('ACME');
    expect(await readBackup(text, 'secret123')).toEqual(data);
    await expect(readBackup(text, 'mauvais')).rejects.toThrow(/incorrect/);
    await expect(readBackup(text)).rejects.toThrow(/mot de passe/);
    await expect(encryptBackup(data, '123')).rejects.toThrow(/6 caractères/);
  });
  it('rappelle de sauvegarder après un mois', () => {
    const tx = { id: 'a', type: 'expense' as const, name: 'x', category: 'autres', amount: 1, date: '2026-11-01' };
    const real = { ...emptyData(), transactions: Array.from({ length: 10 }, (_, i) => ({ ...tx, id: `t${i}` })) };
    const now = new Date('2026-12-10T12:00:00Z');
    expect(backupDue(real, now)).toBe(true);
    expect(backupDue({ ...real, lastBackupAt: '2026-12-01T00:00:00Z' }, now)).toBe(false);
    expect(backupDue({ ...real, lastBackupAt: '2026-10-01T00:00:00Z' }, now)).toBe(true);
    expect(backupDue(emptyData(), now)).toBe(false);
  });
  it('nomme le fichier avec la date', () => {
    expect(backupFileName(new Date('2026-12-10T12:00:00Z'))).toBe('budget-sauvegarde-2026-12-10.json');
  });
});
