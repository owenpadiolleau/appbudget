import type { LucideIcon } from 'lucide-react';

interface Props {
  icon: LucideIcon;
  label: string;
  /** Couleur CSS (variable) de la pastille. */
  color: string;
  onClick: () => void;
  sub?: string;
}

/** Tuile ronde (catégorie, compte) : un toucher = une action. */
export function Tile({ icon: Icon, label, color, onClick, sub }: Props) {
  return (
    <button type="button" onClick={onClick} className="press flex min-w-0 flex-col items-center gap-1.5 py-1">
      <span
        className="flex size-[52px] items-center justify-center rounded-full"
        style={{ background: `color-mix(in srgb, ${color} 13%, var(--surface))`, color }}
      >
        <Icon size={22} strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="w-full truncate text-center text-[11px] leading-tight font-semibold">{label}</span>
      {sub && <span className="tabular -mt-1 text-[10px] text-muted">{sub}</span>}
    </button>
  );
}
