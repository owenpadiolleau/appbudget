import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Field } from '../../components/ui/Field';
import { Sheet } from '../../components/ui/Sheet';
import { PROFILE_EMOJIS, PROFILE_TONES, type Profile, type ProfileLook } from '../../store/profiles';
import { LookPicker } from './LookPicker';
import { RestoreFlow } from '../compte/RestoreFlow';
import { useApp } from '../../store/useApp';
import { Avatar } from './Avatar';

type Mode = { kind: 'list' } | { kind: 'add' } | { kind: 'restore' } | { kind: 'edit'; profile: Profile; confirmDelete: boolean };

/** Choisir, créer, renommer ou supprimer un profil. Chaque profil a ses propres comptes et opérations. */
export function ProfileSheet({ onClose }: { onClose: () => void }) {
  const { profiles, activeId } = useApp((s) => s.profiles);
  const switchProfile = useApp((s) => s.switchProfile);
  const addProfile = useApp((s) => s.addProfile);
  const editProfile = useApp((s) => s.editProfile);
  const deleteProfile = useApp((s) => s.deleteProfile);
  const restoreBackup = useApp((s) => s.restoreBackup);
  const [mode, setMode] = useState<Mode>({ kind: 'list' });
  const [name, setName] = useState('');
  const [look, setLook] = useState<ProfileLook>({ emoji: PROFILE_EMOJIS[1] });
  const preview = (tone: string) => (
    <div className="flex justify-center">
      <Avatar profile={{ name: name || '?', tone, ...look }} size={72} />
    </div>
  );
  const emojiPicker = <LookPicker look={look} onChange={setLook} />;

  return (
    <Sheet label="Profils" onClose={onClose}>
      <div className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1 pb-2">
        <h2 className="text-center text-[18px] font-extrabold">Profils</h2>

        {mode.kind === 'list' && (
          <>
            <p className="text-center text-[13px] text-muted">Chaque profil a son budget et ses comptes, sur cet appareil.</p>
            <ul className="flex flex-col gap-2">
              {profiles.map((p) => {
                const active = p.id === activeId;
                return (
                  <li key={p.id} className={`flex items-center gap-1 rounded-2xl pr-1 ${active ? 'bg-surface-2' : ''}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (!active) void switchProfile(p.id);
                      }}
                      className="press flex min-h-14 flex-1 items-center gap-3 px-3 text-left"
                    >
                      <Avatar profile={p} />
                      <span className="flex-1 truncate text-[15px] font-bold">{p.name}</span>
                      {active && <Check size={18} className="text-accent" aria-label="Profil actif" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Modifier ${p.name}`}
                      onClick={() => {
                        setName(p.name);
                        setLook({ emoji: p.emoji ?? PROFILE_EMOJIS[0], ...(p.photo ? { photo: p.photo } : {}) });
                        setMode({ kind: 'edit', profile: p, confirmDelete: false });
                      }}
                      className="press flex size-10 items-center justify-center rounded-full text-muted"
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => {
                setName('');
                setLook({ emoji: PROFILE_EMOJIS[(profiles.length + 1) % PROFILE_EMOJIS.length]! });
                setMode({ kind: 'add' });
              }}
              className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink"
            >
              <Plus size={18} aria-hidden="true" /> Ajouter un profil
            </button>
            <button type="button" onClick={() => setMode({ kind: 'restore' })} className="press min-h-11 text-[13px] font-bold text-muted">
              Ajouter depuis une sauvegarde
            </button>
          </>
        )}

        {mode.kind === 'restore' && (
          <div className="flex flex-col gap-3">
            <p className="text-center text-[13px] text-muted">Le profil sauvegardé (prénom, avatar, opérations, comptes) sera ajouté sur cet appareil.</p>
            <RestoreFlow
              onContent={(content) => {
                onClose();
                void restoreBackup(content, true);
              }}
            />
            <button type="button" onClick={() => setMode({ kind: 'list' })} className="press min-h-11 text-[13px] font-bold text-muted">
              Annuler
            </button>
          </div>
        )}

        {mode.kind === 'add' && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              onClose();
              void addProfile(name, look);
            }}
          >
            {preview(PROFILE_TONES[profiles.length % PROFILE_TONES.length]!)}
            <Field label="Prénom" value={name} onChange={setName} placeholder="Maya" autoFocus maxLength={24} />
            {emojiPicker}
            <p className="text-[12px] text-muted">Le nouveau profil démarre vide : il aura son propre budget et ses comptes.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode({ kind: 'list' })} className="press min-h-12 flex-1 rounded-2xl bg-surface-2 text-[14px] font-bold">
                Annuler
              </button>
              <button type="submit" disabled={!name.trim()} className="press min-h-12 flex-1 rounded-2xl bg-accent text-[14px] font-bold text-accent-ink disabled:opacity-40">
                Créer
              </button>
            </div>
          </form>
        )}

        {mode.kind === 'edit' && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              editProfile(mode.profile.id, { name, emoji: look.emoji, photo: look.photo });
              setMode({ kind: 'list' });
            }}
          >
            {preview(mode.profile.tone)}
            <Field label="Prénom" value={name} onChange={setName} autoFocus maxLength={24} />
            {emojiPicker}
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode({ kind: 'list' })} className="press min-h-12 flex-1 rounded-2xl bg-surface-2 text-[14px] font-bold">
                Annuler
              </button>
              <button type="submit" disabled={!name.trim()} className="press min-h-12 flex-1 rounded-2xl bg-accent text-[14px] font-bold text-accent-ink disabled:opacity-40">
                Enregistrer
              </button>
            </div>
            {profiles.length > 1 &&
              (mode.confirmDelete ? (
                <div className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3">
                  <p className="text-[13px]">Supprimer {mode.profile.name} et toutes ses données ? Pense à faire une sauvegarde avant.</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      void deleteProfile(mode.profile.id);
                    }}
                    className="press min-h-11 rounded-2xl bg-danger text-[13px] font-bold text-danger-ink"
                  >
                    Oui, supprimer
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode({ ...mode, confirmDelete: true })}
                  className="press flex min-h-11 items-center justify-center gap-2 text-[13px] font-bold text-danger"
                >
                  <Trash2 size={16} aria-hidden="true" /> Supprimer ce profil
                </button>
              ))}
          </form>
        )}
      </div>
    </Sheet>
  );
}
