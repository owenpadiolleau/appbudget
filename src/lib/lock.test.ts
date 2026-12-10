import { describe, expect, it } from 'vitest';
import { biometricName, checkPin, createLock, isValidPin } from './lock';

describe('verrouillage', () => {
  it('vérifie le code sans jamais le stocker en clair', async () => {
    const lock = await createLock('1234');
    expect(JSON.stringify(lock)).not.toContain('1234');
    expect(await checkPin(lock, '1234')).toBe(true);
    expect(await checkPin(lock, '4321')).toBe(false);
    expect(await checkPin(lock, '12a4')).toBe(false);
  });
  it('refuse un code qui n’a pas 4 chiffres', async () => {
    expect(isValidPin('123')).toBe(false);
    await expect(createLock('12345')).rejects.toThrow();
  });
  it('nomme la biométrie selon l’appareil', () => {
    expect(biometricName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('Face ID / Touch ID');
    expect(biometricName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows Hello');
    expect(biometricName('Mozilla/5.0 (Linux; Android 15; Pixel 7)')).toBe('empreinte / visage');
  });
});
