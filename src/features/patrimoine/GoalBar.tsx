import { formatEURRound, formatPct } from '../../lib/format';

/** Progression vers un objectif d'épargne. */
export function GoalBar({ value, goal }: { value: number; goal: number }) {
  const ratio = goal > 0 ? Math.min(1, value / goal) : 0;
  const done = value >= goal;
  return (
    <div className="flex flex-col gap-1">
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div
          className="grow-x h-full rounded-full transition-[width] duration-700"
          style={{ width: `${ratio * 100}%`, background: done ? 'var(--income)' : 'var(--precaution)' }}
        />
      </div>
      <p className="tabular text-[11px] font-semibold text-muted">
        {done ? 'Objectif atteint ' : `${formatPct(ratio)} de `}
        {formatEURRound(goal)}
      </p>
    </div>
  );
}
