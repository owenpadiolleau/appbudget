import { monthAbbr } from '../../lib/dates';
import type { TrendPoint } from '../../lib/finance';
import { formatEURRound } from '../../lib/format';

interface Props {
  points: readonly TrendPoint[];
  selected: string;
  onSelect: (month: string) => void;
}

/** Dépenses des derniers mois : une barre par mois, le mois choisi mis en avant. Toucher une barre change de mois. */
export function TrendBars({ points, selected, onSelect }: Props) {
  const max = Math.max(...points.map((p) => p.expenses), 1);
  return (
    <div className="flex h-[150px] items-end gap-2" role="group" aria-label="Dépenses des 6 derniers mois">
      {points.map((p) => {
        const active = p.month === selected;
        const h = p.empty ? 0 : Math.max(4, (p.expenses / max) * 104);
        return (
          <button
            key={p.month}
            type="button"
            onClick={() => onSelect(p.month)}
            aria-pressed={active}
            aria-label={`${monthAbbr(p.month)} : ${p.empty ? 'aucune donnée' : formatEURRound(p.expenses)}`}
            className="press flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
          >
            <span className={`tabular text-[10px] font-bold ${active ? 'text-ink' : 'text-muted'}`}>
              {p.empty ? '' : formatEURRound(p.expenses)}
            </span>
            <span
              className="w-full max-w-9 rounded-t-[4px] transition-[height] duration-500"
              style={{
                height: h,
                background: active ? 'var(--expense)' : 'color-mix(in srgb, var(--expense) 28%, var(--surface))',
              }}
            />
            {p.empty && <span className="h-[2px] w-full max-w-9 rounded-full bg-line" />}
            <span className={`text-[11px] ${active ? 'font-extrabold text-ink' : 'font-semibold text-muted'}`}>{monthAbbr(p.month).replace('.', '')}</span>
          </button>
        );
      })}
    </div>
  );
}
