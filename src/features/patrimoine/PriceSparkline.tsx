import { useSyncExternalStore } from 'react';
import { useWidth } from '../../components/ui/useWidth';
import { formatEUR } from '../../lib/format';
import { cachedHistory, getHistoryVersion, subscribeHistory } from '../../lib/stockQuotes';

const H = 56;

/** Cours d'un titre sur l'année, avec le prix moyen d'achat en pointillés. */
export function PriceSparkline({ symbol, avgCost, name }: { symbol: string; avgCost: number; name: string }) {
  useSyncExternalStore(subscribeHistory, getHistoryVersion);
  const [ref, width] = useWidth<HTMLDivElement>();
  const closes = Object.entries(cachedHistory(symbol)).sort(([a], [b]) => a.localeCompare(b));
  if (closes.length < 2) return null;
  const values = closes.map(([, v]) => v);
  const lo = Math.min(...values, avgCost);
  const hi = Math.max(...values, avgCost);
  const w = Math.max(width, 120);
  const x = (i: number) => 2 + (i / (closes.length - 1)) * (w - 8);
  const y = (v: number) => 4 + (H - 8) * (1 - (v - lo) / (hi - lo || 1));
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const lastV = values.at(-1)!;
  return (
    <div ref={ref} className="flex flex-col gap-1">
      {width > 0 && (
        <svg width={w} height={H} role="img" aria-label={`Cours de ${name} sur un an : de ${formatEUR(values[0]!)} à ${formatEUR(lastV)}, prix moyen ${formatEUR(avgCost)}`}>
          <line x1={0} x2={w} y1={y(avgCost)} y2={y(avgCost)} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="4 3" />
          <path d={d} fill="none" stroke={lastV >= avgCost ? 'var(--income)' : 'var(--danger)'} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(values.length - 1)} cy={y(lastV)} r={4} fill={lastV >= avgCost ? 'var(--income)' : 'var(--danger)'} stroke="var(--surface-2)" strokeWidth={2} />
        </svg>
      )}
      <p className="flex justify-between text-[11px] font-semibold text-muted">
        <span>Cours sur 1 an</span>
        <span className="flex items-center gap-1.5">
          <svg width="14" height="2" aria-hidden="true">
            <line x1="0" x2="14" y1="1" y2="1" stroke="var(--muted)" strokeWidth="2" strokeDasharray="3 2" />
          </svg>
          ton prix moyen
        </span>
      </p>
    </div>
  );
}
