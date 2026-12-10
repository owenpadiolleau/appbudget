import { useId, type InputHTMLAttributes } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  hint?: string;
}

/** Champ de formulaire arrondi, avec libellé au-dessus et unité à droite. */
export function Field({ label, value, onChange, suffix, hint, ...rest }: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-bold">
        {label}
      </label>
      <div className="flex min-h-12 items-center rounded-2xl bg-surface-2 px-4 focus-within:ring-2 focus-within:ring-accent">
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="tabular min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-muted"
          {...rest}
        />
        {suffix && <span className="pl-2 text-[15px] font-bold text-muted">{suffix}</span>}
      </div>
      {hint && <p className="text-[12px] text-muted">{hint}</p>}
    </div>
  );
}
