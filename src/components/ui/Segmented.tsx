interface Props<T extends string> {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}

/** Choix exclusif en pastilles (Clair / Sombre / Auto…). */
export function Segmented<T extends string>({ options, value, onChange, label }: Props<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`press min-h-9 flex-1 rounded-full px-3 text-[13px] ${
            value === o.id ? 'bg-surface font-bold text-ink shadow-card' : 'font-semibold text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
