import { CalendarClock, Minus, Plus } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import type { AppData } from '../../store/types';
import { setIncomeShift } from '../../store/actions';
import { useApp } from '../../store/useApp';

/** Réglage « mois du salaire » : un salaire reçu le 27 compte pour le mois suivant. */
export function IncomeShiftCard({ data }: { data: AppData }) {
  const apply = useApp((s) => s.apply);
  const shift = data.incomeShift ?? { enabled: false, fromDay: 20 };
  const change = (patch: Partial<typeof shift>) => apply((d) => setIncomeShift(d, { ...shift, ...patch }));

  return (
    <Card className="rise flex flex-col gap-3 p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
        <CalendarClock size={18} aria-hidden="true" /> Mois du salaire
      </h2>
      <label className="flex items-start justify-between gap-3 text-[13px]">
        <span>
          <span className="font-bold">Mon salaire de fin de mois sert au mois suivant</span>
          <span className="block text-[12px] text-muted">Ex. le salaire du 27 octobre compte dans le budget de novembre. Concerne le salaire et les aides.</span>
        </span>
        <input
          type="checkbox"
          checked={shift.enabled}
          onChange={(e) => change({ enabled: e.target.checked })}
          className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
        />
      </label>
      {shift.enabled && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2">
          <span className="text-[13px] font-semibold">À partir du</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Jour précédent"
              disabled={shift.fromDay <= 10}
              onClick={() => change({ fromDay: shift.fromDay - 1 })}
              className="press flex size-9 items-center justify-center rounded-full bg-surface disabled:opacity-40"
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <span className="tabular w-16 text-center text-[15px] font-extrabold">{shift.fromDay} du mois</span>
            <button
              type="button"
              aria-label="Jour suivant"
              disabled={shift.fromDay >= 31}
              onClick={() => change({ fromDay: shift.fromDay + 1 })}
              className="press flex size-9 items-center justify-center rounded-full bg-surface disabled:opacity-40"
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
