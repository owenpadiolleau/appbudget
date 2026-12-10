import { Download, Lock, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Field } from '../../components/ui/Field';
import { formatDay } from '../../lib/dates';
import { backupFileName, encryptBackup, isEncryptedBackup, readBackup, serializeBackup } from '../../store/backup';
import type { AppData } from '../../store/types';
import { useApp } from '../../store/useApp';
import { activeProfile } from '../../store/profiles';

type Mode = { kind: 'idle' } | { kind: 'save' } | { kind: 'password'; text: string } | { kind: 'confirm'; data: AppData };

/** Sauvegarder (chiffré par mot de passe, partagé vers iCloud / Drive / Fichiers) ou restaurer ses données. */
export function BackupPanel({ data }: { data: AppData }) {
  const apply = useApp((s) => s.apply);
  const profiles = useApp((s) => s.profiles);
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'idle' });
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setMessage('');
    try {
      const me = activeProfile(profiles);
      const profile = { name: me.name, ...(me.emoji ? { emoji: me.emoji } : {}), ...(me.photo ? { photo: me.photo } : {}) };
      const text = password ? await encryptBackup(data, password, new Date(), profile) : serializeBackup(data, new Date(), profile);
      const file = new File([text], backupFileName(new Date(), me.name), { type: 'application/json' });
      let shared = false;
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Sauvegarde budget' });
          shared = true;
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') return;
        }
      }
      if (!shared) {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      apply((d) => ({ ...d, lastBackupAt: new Date().toISOString() }));
      setMode({ kind: 'idle' });
      setPassword('');
      setPassword2('');
      setMessage(password ? 'Sauvegarde chiffrée créée. Garde bien ton mot de passe : sans lui, impossible de la relire.' : 'Sauvegarde créée.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Sauvegarde impossible.');
    } finally {
      setBusy(false);
    }
  };

  const open = async (text: string, pwd?: string) => {
    try {
      setMode({ kind: 'confirm', data: await readBackup(text, pwd) });
      setMessage('');
      setPassword('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Fichier illisible.');
    }
  };

  const mismatch = password !== '' && password2 !== '' && password !== password2;
  const tooShort = password !== '' && password.length < 6;

  return (
    <div className="flex flex-col gap-2.5">
      {mode.kind === 'idle' && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode({ kind: 'save' })}
            className="press flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink"
          >
            <Download size={16} aria-hidden="true" /> Sauvegarder
          </button>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="press flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[13px] font-bold"
          >
            <Upload size={16} aria-hidden="true" /> Restaurer
          </button>
        </div>
      )}
      <p className="text-[12px] text-muted">
        {data.lastBackupAt ? `Dernière sauvegarde : ${formatDay(data.lastBackupAt.slice(0, 10))}` : 'Aucune sauvegarde pour l’instant.'}
      </p>

      {mode.kind === 'save' && (
        <form
          className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!mismatch && !tooShort && (password === '' || password2 !== '')) void save();
          }}
        >
          <p className="flex items-center gap-2 text-[13px] font-bold">
            <Lock size={16} className="text-income" aria-hidden="true" /> Protéger par un mot de passe (conseillé)
          </p>
          <Field label="Mot de passe" type="password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="6 caractères minimum" />
          {password && <Field label="Confirme le mot de passe" type="password" value={password2} onChange={setPassword2} autoComplete="new-password" />}
          {(mismatch || tooShort) && (
            <p className="text-[12px] font-semibold text-danger">{tooShort ? '6 caractères minimum.' : 'Les deux mots de passe sont différents.'}</p>
          )}
          <p className="text-[12px] text-muted">Sur téléphone, tu choisis ensuite où la ranger : iCloud Drive, Google Drive, Fichiers…</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode({ kind: 'idle' })} className="press min-h-11 flex-1 rounded-2xl bg-surface text-[13px] font-bold">
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy || mismatch || tooShort || (password !== '' && password2 === '')}
              className="press min-h-11 flex-1 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink disabled:opacity-40"
            >
              {password ? 'Créer (chiffrée)' : 'Créer sans mot de passe'}
            </button>
          </div>
        </form>
      )}

      {mode.kind === 'password' && (
        <form
          className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            void open(mode.text, password);
          }}
        >
          <Field label="Mot de passe de la sauvegarde" type="password" value={password} onChange={setPassword} autoFocus autoComplete="current-password" />
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode({ kind: 'idle' })} className="press min-h-11 flex-1 rounded-2xl bg-surface text-[13px] font-bold">
              Annuler
            </button>
            <button type="submit" disabled={!password} className="press min-h-11 flex-1 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink disabled:opacity-40">
              Ouvrir
            </button>
          </div>
        </form>
      )}

      {mode.kind === 'confirm' && (
        <div className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3.5">
          <p className="text-[13px]">
            Remplacer les données de ce profil par cette sauvegarde ({mode.data.transactions.length} opérations, {mode.data.accounts.length} comptes) ?
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode({ kind: 'idle' })} className="press min-h-10 flex-1 rounded-2xl bg-surface text-[13px] font-bold">
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                const next = mode.data;
                apply(() => next);
                setMode({ kind: 'idle' });
                setMessage('Sauvegarde restaurée.');
              }}
              className="press min-h-10 flex-1 rounded-2xl bg-accent text-[13px] font-bold text-accent-ink"
            >
              Remplacer
            </button>
          </div>
        </div>
      )}

      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const text = await f.text();
          if (isEncryptedBackup(text)) {
            setPassword('');
            setMode({ kind: 'password', text });
          } else void open(text);
        }}
      />
      {message && <p className="text-[12px] font-semibold text-muted">{message}</p>}
    </div>
  );
}
