import { ArrowLeft, ArrowRight, FileUp, Keyboard, Plus, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { keypadValue } from '../../lib/keypad';
import { PROFILE_EMOJIS, PROFILE_TONES, activeProfile, firstName, isFreshIndex, type ProfileLook } from '../../store/profiles';
import { LookPicker } from '../profils/LookPicker';
import { RestoreFlow } from '../compte/RestoreFlow';
import type { BackupContent } from '../../store/backup';
import { formatDay } from '../../lib/dates';
import { useApp } from '../../store/useApp';
import { Avatar } from '../profils/Avatar';
import { ProfileSheet } from '../profils/ProfileSheet';

interface Person {
  name: string;
  look: ProfileLook;
}

type Step = 'hello' | 'who' | 'pick' | 'start' | 'balance' | 'restore';

/**
 * Premier lancement : bienvenue → qui utilise l'app (profils avec avatar) → comment démarrer.
 * Pour un profil ajouté plus tard, on va directement à « comment démarrer ».
 */
export function Welcome({ onImport }: { onImport: () => void }) {
  const index = useApp((s) => s.profiles);
  const start = useApp((s) => s.start);
  const setupProfiles = useApp((s) => s.setupProfiles);
  const restoreBackup = useApp((s) => s.restoreBackup);
  const [backup, setBackup] = useState<BackupContent | null>(null);
  const fresh = isFreshIndex(index);
  const profile = activeProfile(index);
  const [step, setStep] = useState<Step>(fresh ? 'hello' : 'start');
  // Le parcours complet n'est montré qu'au premier lancement : on garde l'info pour l'indicateur d'étapes.
  const [fullFlow] = useState(fresh);
  const [people, setPeople] = useState<Person[]>([{ name: '', look: { emoji: PROFILE_EMOJIS[0] } }]);
  const [balance, setBalance] = useState('');
  const [showProfiles, setShowProfiles] = useState(false);

  const valid = people.filter((p) => p.name.trim());
  const setPerson = (i: number, patch: Partial<Person>) => setPeople((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const createProfiles = async (activeIndex: number) => {
    await setupProfiles(valid.map((p) => ({ name: p.name, ...p.look })), activeIndex);
    setStep('start');
  };

  return (
    <div className="safe-top mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10">
      {fullFlow && step !== 'hello' && <Steps current={step === 'who' ? 0 : step === 'pick' ? 1 : 2} />}
      {step === 'hello' && (
        <div className="flex flex-1 flex-col justify-between">
          <div className="rise flex flex-col gap-4 pt-6">
            <div className="flex -space-x-3">
              {['🦊', '🐼', '🐨'].map((e, i) => (
                <span
                  key={e}
                  className="flex size-16 items-center justify-center rounded-full border-4 border-bg text-[30px]"
                  style={{ background: `color-mix(in srgb, var(--tone-${PROFILE_TONES[i]}) 18%, var(--surface))` }}
                >
                  {e}
                </span>
              ))}
            </div>
            <h1 className="text-[34px] leading-tight font-extrabold tracking-tight">
              Ton argent,
              <br />
              enfin clair.
            </h1>
            <p className="text-[15px] text-muted">
              Importe tes relevés, vois où part ton argent chaque mois et suis tes livrets et ton PEA. Tout reste sur ton appareil, rien n'est envoyé.
            </p>
          </div>
          <div className="rise flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setStep('who')}
              className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent text-[16px] font-bold text-accent-ink"
            >
              C'est parti <ArrowRight size={18} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setStep('restore')} className="press min-h-12 text-[14px] font-bold text-muted">
              J'ai déjà une sauvegarde
            </button>
          </div>
        </div>
      )}

      {step === 'who' && (
        <form
          className="flex flex-1 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid.length === 0) return;
            if (valid.length === 1) void createProfiles(0);
            else setStep('pick');
          }}
        >
          <BackButton onClick={() => setStep('hello')} />
          <div className="rise flex flex-col gap-1.5">
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">Qui va utiliser l'app ?</h1>
            <p className="text-[14px] text-muted">Chaque personne a son propre budget et ses comptes. Choisis un avatar pour la reconnaître d'un coup d'œil.</p>
          </div>

          <div className="flex flex-col gap-3">
            {people.map((p, i) => (
              <div key={i} className="rise flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
                <div className="flex items-center gap-3">
                  <Avatar profile={{ name: p.name || '?', tone: PROFILE_TONES[i % PROFILE_TONES.length]!, ...p.look }} size={56} />
                  <input
                    value={p.name}
                    onChange={(e) => setPerson(i, { name: e.target.value })}
                    placeholder={i === 0 ? 'Ton prénom' : 'Son prénom'}
                    aria-label={i === 0 ? 'Ton prénom' : `Prénom de la personne ${i + 1}`}
                    maxLength={24}
                    autoFocus={i === people.length - 1}
                    className="min-h-12 min-w-0 flex-1 rounded-2xl bg-surface-2 px-4 text-[16px] font-bold outline-none focus:ring-2 focus:ring-accent"
                  />
                  {i > 0 && (
                    <button
                      type="button"
                      aria-label="Retirer"
                      onClick={() => setPeople((all) => all.filter((_, j) => j !== i))}
                      className="press flex size-10 shrink-0 items-center justify-center rounded-full text-muted"
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <LookPicker look={p.look} onChange={(look) => setPerson(i, { look })} />
              </div>
            ))}
            {people.length < 6 && (
              <button
                type="button"
                onClick={() => setPeople((all) => [...all, { name: '', look: { emoji: PROFILE_EMOJIS[all.length % PROFILE_EMOJIS.length]! } }])}
                className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-[14px] font-bold text-muted"
              >
                <Plus size={18} aria-hidden="true" /> Ajouter quelqu'un (conjoint, coloc, enfant…)
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={valid.length === 0}
            className="press mt-auto flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent text-[16px] font-bold text-accent-ink disabled:opacity-40"
          >
            Continuer <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
      )}

      {step === 'pick' && (
        <div className="flex flex-1 flex-col gap-5">
          <BackButton onClick={() => setStep('who')} />
          <div className="rise flex flex-col gap-1.5">
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">Qui commence ?</h1>
            <p className="text-[14px] text-muted">Les autres t'attendent : on passe d'un profil à l'autre en touchant l'avatar.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {valid.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => void createProfiles(i)}
                className="press rise flex flex-col items-center gap-2 rounded-card bg-surface p-5 shadow-card"
              >
                <Avatar profile={{ name: p.name, tone: PROFILE_TONES[i % PROFILE_TONES.length]!, ...p.look }} size={80} />
                <span className="text-[16px] font-extrabold">{p.name.trim()}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'start' && (
        <div className="flex flex-1 flex-col gap-5">
          <div className="rise flex flex-col items-start gap-3 pt-4">
            <button type="button" onClick={() => setShowProfiles(true)} className="press rounded-full" aria-label="Changer de profil">
              <Avatar profile={profile} size={64} />
            </button>
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">Salut {firstName(profile.name)} ! Comment tu démarres ?</h1>
          </div>
          <div className="flex flex-col gap-3">
            <Choice
              icon={FileUp}
              title="Importer mes relevés"
              text="Le plus rapide : un PDF de ta banque et tout se range tout seul. Conseillé."
              accent
              onClick={() => {
                start('empty', 0);
                onImport();
              }}
            />
            <Choice icon={Keyboard} title="Tout saisir à la main" text="Tu notes tes dépenses au fil de l'eau." onClick={() => setStep('balance')} />
            <Choice icon={Sparkles} title="Explorer avec des exemples" text="Pour faire le tour de l'app avant de te lancer." onClick={() => start('demo')} />
          </div>
          {index.profiles.length > 1 && (
            <button type="button" onClick={() => setShowProfiles(true)} className="press mt-auto min-h-11 text-[13px] font-bold text-muted">
              Ce n'est pas toi ? Changer de profil
            </button>
          )}
        </div>
      )}

      {step === 'balance' && (
        <form
          className="flex flex-1 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start('empty', keypadValue(balance.replace(/\s/g, '')));
          }}
        >
          <BackButton onClick={() => setStep('start')} />
          <label htmlFor="balance" className="rise text-[24px] leading-tight font-extrabold tracking-tight">
            Combien as-tu sur ton compte courant ?
          </label>
          <div className="rise flex items-center rounded-2xl bg-surface px-4 shadow-card focus-within:ring-2 focus-within:ring-accent">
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
          <p className="text-[12px] text-muted">Tu pourras le recaler plus tard, ou il se calera tout seul avec ton premier relevé.</p>
          <button type="submit" className="press mt-auto min-h-14 rounded-2xl bg-accent text-[16px] font-bold text-accent-ink">
            C'est parti
          </button>
        </form>
      )}

      {step === 'restore' && (
        <div className="flex flex-1 flex-col gap-5">
          <BackButton
            onClick={() => {
              setBackup(null);
              setStep('hello');
            }}
          />
          {backup === null ? (
            <>
              <div className="rise flex flex-col gap-1.5">
                <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">Retrouve tes données</h1>
                <p className="text-[14px] text-muted">
                  Choisis le fichier de sauvegarde créé depuis Réglages (dans iCloud Drive, Google Drive, Fichiers, tes e-mails…). S'il est protégé, on te demandera son mot de passe.
                </p>
              </div>
              <RestoreFlow onContent={setBackup} />
            </>
          ) : (
            <div className="rise flex flex-1 flex-col items-center gap-4 pt-6 text-center">
              <Avatar profile={{ name: backup.profile?.name ?? 'Moi', tone: PROFILE_TONES[0], emoji: backup.profile?.emoji ?? PROFILE_EMOJIS[0], photo: backup.profile?.photo }} size={96} />
              <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">
                {backup.profile ? `Re-bonjour ${firstName(backup.profile.name)} !` : 'Sauvegarde trouvée'}
              </h1>
              <p className="text-[14px] text-muted">
                {backup.data.transactions.length} opérations et {backup.data.accounts.length} comptes
                {backup.data.lastBackupAt ? `, sauvegardés le ${formatDay(backup.data.lastBackupAt.slice(0, 10)).replace(/\.$/, '')}` : ''}.
              </p>
              <button
                type="button"
                onClick={() => void restoreBackup(backup, false)}
                className="press mt-auto flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-[16px] font-bold text-accent-ink"
              >
                Tout récupérer <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {showProfiles && <ProfileSheet onClose={() => setShowProfiles(false)} />}
    </div>
  );
}

/** Indicateur discret : Profils → Qui commence → Démarrage. */
function Steps({ current }: { current: number }) {
  return (
    <div className="-mt-8 mb-4 flex justify-center gap-1.5" aria-label={`Étape ${current + 1} sur 3`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={`h-1.5 rounded-full transition-all ${i <= current ? 'w-6 bg-accent' : 'w-1.5 bg-line'}`} />
      ))}
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Retour" className="press flex size-11 items-center justify-center rounded-full bg-surface shadow-card">
      <ArrowLeft size={18} aria-hidden="true" />
    </button>
  );
}

function Choice({
  icon: Icon,
  title,
  text,
  accent = false,
  onClick,
}: {
  icon: typeof FileUp;
  title: string;
  text: string;
  accent?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`press rise flex items-center gap-4 rounded-card p-4 text-left shadow-card ${accent ? 'bg-accent text-accent-ink' : 'bg-surface'}`}
    >
      <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${accent ? 'bg-white/20' : 'bg-surface-2'}`}>
        <Icon size={22} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-extrabold">{title}</span>
        <span className={`block text-[13px] ${accent ? 'text-accent-ink/85' : 'text-muted'}`}>{text}</span>
      </span>
    </button>
  );
}
