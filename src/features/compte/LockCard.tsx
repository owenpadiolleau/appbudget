import { LockKeyhole } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Field } from '../../components/ui/Field';
import { PIN_LENGTH, biometricAvailable, biometricName, createLock, isValidPin, registerBiometric } from '../../lib/lock';
import { activeProfile } from '../../store/profiles';
import { useApp } from '../../store/useApp';

/** Réglage « Verrouillage » : code à 4 chiffres pour ouvrir l'app, et Face ID / empreinte en plus. */
export function LockCard() {
  const index = useApp((s) => s.profiles);
  const setLock = useApp((s) => s.setLock);
  const profile = activeProfile(index);
  const lock = profile.lock;
  const [editing, setEditing] = useState(false);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [message, setMessage] = useState('');
  const [bioOk, setBioOk] = useState(false);
  useEffect(() => {
    void biometricAvailable().then(setBioOk);
  }, []);

  const digits = (v: string) => v.replace(/\D/g, '').slice(0, PIN_LENGTH);
  const mismatch = pin2.length === PIN_LENGTH && pin !== pin2;

  const savePin = async () => {
    if (!isValidPin(pin) || pin !== pin2) return;
    const next = await createLock(pin);
    // Changer de code garde la biométrie déjà activée.
    setLock(profile.id, lock?.credentialId ? { ...next, credentialId: lock.credentialId } : next);
    setEditing(false);
    setPin('');
    setPin2('');
    setMessage(lock ? 'Code modifié.' : 'Code activé : il sera demandé à chaque ouverture de l’app.');
  };

  const toggleBio = async () => {
    if (!lock) return;
    if (lock.credentialId) {
      const { credentialId: _id, ...rest } = lock;
      setLock(profile.id, rest);
      return;
    }
    try {
      setLock(profile.id, { ...lock, credentialId: await registerBiometric(profile.name) });
      setMessage(`${biometricName()} activé sur cet appareil.`);
    } catch (e) {
      setMessage(e instanceof Error && e.name !== 'NotAllowedError' ? e.message : 'Activation annulée.');
    }
  };

  return (
    <Card className="rise flex flex-col gap-3 p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
        <LockKeyhole size={18} aria-hidden="true" /> Verrouillage
      </h2>
      <p className="text-[13px] text-muted">
        {lock
          ? `Un code est demandé à l'ouverture de l'app, et après une minute passée ailleurs.`
          : `Protège ${profile.name} par un code à ${PIN_LENGTH} chiffres, comme une appli bancaire.`}
      </p>

      {editing ? (
        <form
          className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            void savePin();
          }}
        >
          <Field label={lock ? 'Nouveau code' : 'Code'} type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(v) => setPin(digits(v))} autoFocus placeholder="4 chiffres" />
          <Field label="Confirme le code" type="password" inputMode="numeric" autoComplete="new-password" value={pin2} onChange={(v) => setPin2(digits(v))} />
          {mismatch && <p className="text-[12px] font-semibold text-danger">Les deux codes sont différents.</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} className="press min-h-11 flex-1 rounded-2xl bg-surface text-[13px] font-bold">
              Annuler
            </button>
            <button type="submit" disabled={!isValidPin(pin) || pin !== pin2} className="press min-h-11 flex-1 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink disabled:opacity-40">
              Enregistrer le code
            </button>
          </div>
        </form>
      ) : lock ? (
        <>
          {bioOk && (
            <label className="flex items-center justify-between gap-3 text-[13px]">
              <span>
                <span className="font-bold">Déverrouiller avec {biometricName()}</span>
                <span className="block text-[12px] text-muted">Sur cet appareil. Le code reste possible en secours.</span>
              </span>
              <input type="checkbox" checked={Boolean(lock.credentialId)} onChange={() => void toggleBio()} className="size-5 shrink-0 accent-[var(--accent)]" />
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(true)} className="press min-h-11 rounded-2xl bg-surface-2 text-[13px] font-bold">
              Changer le code
            </button>
            <button
              type="button"
              onClick={() => {
                setLock(profile.id, undefined);
                setMessage('Code retiré.');
              }}
              className="press min-h-11 rounded-2xl bg-surface-2 text-[13px] font-bold text-danger"
            >
              Retirer le code
            </button>
          </div>
        </>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="press min-h-11 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink">
          Activer un code
        </button>
      )}
      {message && <p className="text-[12px] font-semibold text-muted">{message}</p>}
    </Card>
  );
}
