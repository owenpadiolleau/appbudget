import { Camera, Smile, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { squareThumbnail } from '../../lib/image';
import { PROFILE_EMOJIS, firstEmoji, type ProfileLook } from '../../store/profiles';

interface Props {
  look: ProfileLook;
  onChange: (look: ProfileLook) => void;
}

/** Choix de l'avatar : emojis proposés, n'importe quel autre emoji (clavier), ou une photo importée. */
export function LookPicker({ look, onChange }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState(false);
  const [error, setError] = useState('');
  const isSuggested = (PROFILE_EMOJIS as readonly string[]).includes(look.emoji ?? '');
  const chip = (selected: boolean) => `press flex size-10 items-center justify-center rounded-full text-[20px] ${selected && !look.photo ? 'bg-selected' : 'bg-surface-2'}`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Avatar">
        {PROFILE_EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            role="radio"
            aria-checked={look.emoji === e && !look.photo}
            aria-label={`Avatar ${e}`}
            onClick={() => {
              setCustom(false);
              onChange({ emoji: e });
            }}
            className={chip(look.emoji === e)}
          >
            {e}
          </button>
        ))}
        {look.emoji && !isSuggested && (
          <button type="button" role="radio" aria-checked={!look.photo} aria-label={`Avatar ${look.emoji}`} onClick={() => onChange({ emoji: look.emoji })} className={chip(true)}>
            {look.emoji}
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setCustom((c) => !c)}
          className="press flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-surface-2 text-[13px] font-bold"
        >
          <Smile size={16} aria-hidden="true" /> Autre emoji
        </button>
        <button
          type="button"
          onClick={() => file.current?.click()}
          className={`press flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold ${look.photo ? 'bg-selected text-selected-ink' : 'bg-surface-2'}`}
        >
          <Camera size={16} aria-hidden="true" /> {look.photo ? 'Changer la photo' : 'Photo'}
        </button>
        {look.photo && (
          <button
            type="button"
            aria-label="Retirer la photo"
            onClick={() => onChange({ emoji: look.emoji ?? PROFILE_EMOJIS[0] })}
            className="press flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {custom && (
        <input
          autoFocus
          aria-label="Tape un emoji"
          placeholder="Tape ou colle un emoji 🙂"
          className="min-h-11 rounded-2xl bg-surface-2 px-4 text-[18px] outline-none focus:ring-2 focus:ring-accent"
          onChange={(e) => {
            const emoji = firstEmoji(e.target.value);
            if (emoji) {
              onChange({ emoji });
              setCustom(false);
              setError('');
            }
          }}
        />
      )}
      {error && <p className="text-[12px] font-semibold text-danger">{error}</p>}
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            onChange({ emoji: look.emoji, photo: await squareThumbnail(f) });
            setError('');
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Image illisible.');
          }
        }}
      />
    </div>
  );
}
