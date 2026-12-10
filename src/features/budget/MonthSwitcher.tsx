import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonth } from '../../lib/dates';
import { addMonths, type Month } from '../../lib/finance';

interface Props {
  month: Month;
  max: Month;
  onChange: (m: Month) => void;
}

/** ‹ Décembre 2026 › : impossible d'aller dans le futur. */
export function MonthSwitcher({ month, max, onChange }: Props) {
  const atMax = month >= max;
  const btn = 'press flex size-11 items-center justify-center rounded-full bg-surface shadow-card disabled:opacity-35';
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" className={btn} aria-label="Mois précédent" onClick={() => onChange(addMonths(month, -1))}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <span className="text-[16px] font-extrabold" aria-live="polite">
        {formatMonth(month)}
      </span>
      <button type="button" className={btn} aria-label="Mois suivant" disabled={atMax} onClick={() => onChange(addMonths(month, 1))}>
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
