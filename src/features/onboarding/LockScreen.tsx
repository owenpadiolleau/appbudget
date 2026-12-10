import { Delete, Fingerprint, ScanFace } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PIN_LENGTH, biometricName, checkPin, verifyBiometric } from '../../lib/lock';
import { cascadeDelay, launchDone } from '../../lib/launch';
import { LogoMark } from '../launch/LaunchIntro';
import { activeProfile, firstName } from '../../store/profiles';
import { useApp } from '../../store/useApp';
import { Avatar } from '../profils/Avatar';

/** Entrée en cascade (après l'animation de lancement s'il y en a une). */
const enter = (atMs: number) => ({ className: 'cascade', style: { animationDelay: `${cascadeDelay(atMs)}ms` } });

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'back'] as const;

/** Écran de verrouillage au lancement, comme une appli bancaire : code à 4 chiffres ou Face ID / empreinte. */
export function LockScreen() {
  const index = useApp((s) => s.profiles);
  const unlock = useApp((s) => s.unlock);
  const unpick = useApp((s) => s.unpick);
  const deleteProfile = useApp((s) => s.deleteProfile);
  const resetAll = useApp((s) => s.resetAll);
  const profile = activeProfile(index);
  const lock = profile.lock;
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(0);
  const [checking, setChecking] = useState(false);
  const [forgot, setForgot] = useState<'no' | 'help' | 'confirm'>('no');
  const tried = useRef(false);
  const isIos = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  const BioIcon = isIos ? ScanFace : Fingerprint;

  const bio = async () => {
    if (!lock?.credentialId) return;
    if (await verifyBiometric(lock.credentialId)) unlock(profile.id);
  };

  // On propose la biométrie dès l'ouverture, après l'animation (certains navigateurs exigent un toucher : le bouton reste là).
  const [delays] = useState(() => ({
    logo: enter(1900),
    avatar: enter(2000),
    title: enter(2070),
    text: enter(2130),
    dots: enter(2190),
    keys: KEYS.map((_, i) => enter(2240 + i * 25)),
    foot: enter(2560),
  }));
  useEffect(() => {
    if (tried.current || !lock?.credentialId) return;
    tried.current = true;
    void launchDone().then(bio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const press = async (k: (typeof KEYS)[number]) => {
    if (checking || !lock) return;
    if (k === 'bio') return void bio();
    if (k === 'back') return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, PIN_LENGTH);
    setPin(next);
    if (next.length < PIN_LENGTH) return;
    setChecking(true);
    const ok = await checkPin(lock, next);
    setChecking(false);
    if (ok) unlock(profile.id);
    else {
      setShake((n) => n + 1);
      setPin('');
    }
  };

  // Ordinateur : on tape le code au clavier.
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) void pressRef.current(e.key as (typeof KEYS)[number]);
      else if (e.key === 'Backspace') void pressRef.current('back');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-between gap-6 safe-top px-6 pb-12">
      <div className="flex flex-col items-center gap-3 pt-2 text-center">
        <span {...delays.logo}>
          <LogoMark />
        </span>
        <span {...delays.avatar}>
          <Avatar profile={profile} size={84} />
        </span>
        <h1 className={`${delays.title.className} text-[24px] font-extrabold tracking-tight`} style={delays.title.style}>
          Bonjour {firstName(profile.name)}
        </h1>
        <p className={`${delays.text.className} text-[14px] text-muted`} style={delays.text.style}>
          Entre ton code pour ouvrir l'app
        </p>
        <div key={shake} className={`mt-2 flex gap-4 ${shake ? 'shake' : delays.dots.className}`} style={shake ? undefined : delays.dots.style} aria-label={`${pin.length} chiffre${pin.length > 1 ? 's' : ''} sur ${PIN_LENGTH}`} role="status">
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span key={i} className={`size-3.5 rounded-full transition-colors ${i < pin.length ? 'bg-ink' : 'bg-line'}`} />
          ))}
        </div>
        {shake > 0 && pin === '' && <p className="text-[13px] font-semibold text-danger">Code incorrect</p>}
      </div>

      {forgot === 'no' ? (
        <div className="grid w-full grid-cols-3 gap-3">
          {KEYS.map((k, i) =>
            k === 'bio' ? (
              lock?.credentialId ? (
                <button key={k} type="button" onClick={() => void press(k)} aria-label={`Déverrouiller avec ${biometricName()}`} style={delays.keys[i]!.style} className="cascade press flex h-16 items-center justify-center rounded-full text-accent">
                  <BioIcon size={30} aria-hidden="true" />
                </button>
              ) : (
                <span key={k} />
              )
            ) : (
              <button
                key={k}
                type="button"
                onClick={() => void press(k)}
                aria-label={k === 'back' ? 'Effacer' : k}
                style={delays.keys[i]!.style}
                className={`cascade press flex h-16 items-center justify-center rounded-full text-[26px] font-bold ${k === 'back' ? 'text-muted' : 'bg-surface shadow-card'}`}
              >
                {k === 'back' ? <Delete size={24} aria-hidden="true" /> : k}
              </button>
            ),
          )}
        </div>
      ) : (
        <div className="flex w-full flex-col gap-3 rounded-card bg-surface p-5 text-[14px] shadow-card">
          <p className="font-bold">Code oublié ?</p>
          <p className="text-muted">
            Pour protéger tes données, le code ne peut pas être récupéré. Tu peux effacer {profile.name} de cet appareil, puis tout retrouver avec ta dernière
            sauvegarde (écran de bienvenue → « J'ai déjà une sauvegarde »).
          </p>
          {forgot === 'confirm' ? (
            <button
              type="button"
              onClick={() => void (index.profiles.length > 1 ? deleteProfile(profile.id).then(unpick) : resetAll())}
              className="press min-h-12 rounded-2xl bg-danger font-bold text-danger-ink"
            >
              Oui, effacer {profile.name} de cet appareil
            </button>
          ) : (
            <button type="button" onClick={() => setForgot('confirm')} className="press min-h-12 rounded-2xl border border-line font-bold text-danger">
              Effacer ce profil
            </button>
          )}
          <button type="button" onClick={() => setForgot('no')} className="press min-h-11 font-bold text-muted">
            Retour
          </button>
        </div>
      )}

      <div className={`${delays.foot.className} flex gap-6 text-[13px] font-bold text-muted`} style={delays.foot.style}>
        {forgot === 'no' && (
          <button type="button" onClick={() => setForgot('help')} className="press min-h-11">
            Code oublié ?
          </button>
        )}
        {index.profiles.length > 1 && (
          <button type="button" onClick={unpick} className="press min-h-11">
            Changer de profil
          </button>
        )}
      </div>
    </div>
  );
}
