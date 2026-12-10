import { ArrowRight, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { keypadValue } from '../../lib/keypad';
import { activeProfile } from '../../store/profiles';
import { useApp } from '../../store/useApp';
import { Avatar } from '../profils/Avatar';
import { ProfileSheet } from '../profils/ProfileSheet';

/** Premier lancement : partir de zéro ou découvrir avec des exemples. */
export function Welcome() {
  const start = useApp((s) => s.start);
  const [step, setStep] = useState<'choice' | 'balance'>('choice');
  const [balance, setBalance] = useState('');
  const profiles = useApp((st) => st.profiles);
  const profile = activeProfile(profiles);
  const [showProfiles, setShowProfiles] = useState(false);
  const multi = profiles.profiles.length > 1;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-6 pt-20 pb-10">
      <div className="rise flex flex-col gap-4">
        {multi ? (
          <button type="button" onClick={() => setShowProfiles(true)} className="press flex items-center gap-3 self-start rounded-full bg-surface py-1.5 pr-4 pl-1.5 shadow-card">
            <Avatar profile={profile} size={36} />
            <span className="text-[14px] font-bold">Profil de {profile.name} · changer</span>
          </button>
        ) : (
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-16" />
        )}
        <h1 className="text-[32px] leading-tight font-extrabold tracking-tight">Ton budget,<br />simplement.</h1>
        <p className="text-[15px] text-muted">
          Importe tes relevés ou note tes dépenses en deux gestes, vois où part ton argent chaque mois et suis tes livrets et ton PEA.
          Tout reste sur ton appareil.
        </p>
      </div>

      {step === 'choice' ? (
        <div className="rise flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setStep('balance')}
            className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-bold text-white"
          >
            Commencer <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => start('demo')}
            className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-surface text-[15px] font-bold shadow-card"
          >
            <Sparkles size={18} aria-hidden="true" /> Découvrir avec des exemples
          </button>
        </div>
      ) : (
        <form
          className="rise flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start('empty', keypadValue(balance.replace(/\s/g, '')));
          }}
        >
          <label htmlFor="balance" className="text-[15px] font-bold">
            Combien as-tu sur ton compte courant ?
          </label>
          <div className="flex items-center rounded-2xl bg-surface px-4 shadow-card focus-within:ring-2 focus-within:ring-accent">
            <input
              id="balance"
              inputMode="decimal"
              autoFocus
              value={balance}
              onChange={(e) => setBalance(e.target.value.replace(/[^0-9,.\s-]/g, '').replace('.', ','))}
              placeholder="0"
              className="tabular h-14 min-w-0 flex-1 bg-transparent text-[22px] font-extrabold outline-none"
            />
            <span className="text-[22px] font-extrabold text-muted">€</span>
          </div>
          <p className="text-[12px] text-muted">Tu pourras le modifier plus tard.</p>
          <button type="submit" className="press min-h-14 rounded-2xl bg-accent text-[15px] font-bold text-white">
            C'est parti
          </button>
        </form>
      )}
      {showProfiles && <ProfileSheet onClose={() => setShowProfiles(false)} />}
    </div>
  );
}
