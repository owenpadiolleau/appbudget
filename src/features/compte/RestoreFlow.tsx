import { FolderOpen } from 'lucide-react';
import { useRef, useState } from 'react';
import { Field } from '../../components/ui/Field';
import { isEncryptedBackup, readBackupContent, type BackupContent } from '../../store/backup';

interface Props {
  /** Sauvegarde lue et déchiffrée : à confirmer par l'écran appelant. */
  onContent: (content: BackupContent) => void;
  label?: string;
}

/** Ouvre un fichier de sauvegarde, demande le mot de passe s'il est chiffré. */
export function RestoreFlow({ onContent, label = 'Choisir le fichier de sauvegarde' }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [locked, setLocked] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const read = async (text: string, pwd?: string) => {
    setBusy(true);
    try {
      onContent(await readBackupContent(text, pwd));
      setError('');
      setLocked(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fichier illisible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {locked === null ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-[15px] font-bold text-accent-ink"
        >
          <FolderOpen size={18} aria-hidden="true" /> {label}
        </button>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (password) void read(locked, password);
          }}
        >
          <Field label="Mot de passe de la sauvegarde" type="password" value={password} onChange={setPassword} autoFocus autoComplete="current-password" />
          <button type="submit" disabled={!password || busy} className="press min-h-12 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink disabled:opacity-40">
            {busy ? 'Déchiffrement…' : 'Ouvrir'}
          </button>
        </form>
      )}
      {error && <p className="text-[13px] font-semibold text-danger">{error}</p>}
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="Fichier de sauvegarde"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const text = await f.text();
          setError('');
          if (isEncryptedBackup(text)) {
            setPassword('');
            setLocked(text);
          } else void read(text);
        }}
      />
    </div>
  );
}
