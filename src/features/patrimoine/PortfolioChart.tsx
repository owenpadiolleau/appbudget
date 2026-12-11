import { useMemo, useState, useSyncExternalStore } from 'react';
import { Segmented } from '../../components/ui/Segmented';
import { useWidth } from '../../components/ui/useWidth';
import { portfolioSeries, type Account, type SeriesPoint } from '../../lib/finance';
import { formatEUR, formatEURRound, formatPct, formatSigned } from '../../lib/format';
import { cachedHistory, getHistoryVersion, subscribeHistory } from '../../lib/stockQuotes';

type Period = '1m' | '3m' | '6m' | '1y';
const MONTHS: Record<Period, number> = { '1m': 1, '3m': 3, '6m': 6, '1y': 12 };
const H = 190;
const PAD = { top: 12, right: 8, bottom: 22, left: 48 };
const dayFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const toDate = (d: string) => new Date(`${d}T12:00:00Z`);

/** Arrondit vers une graduation lisible (10, 20, 50, 100, 200…). */
function niceStep(range: number): number {
  const raw = range / 3;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? pow * 10;
}

/** Courbe de la valeur des lignes face à l'argent investi, sur 1 mois à 1 an. */
export function PortfolioChart({ account }: { account: Account }) {
  const version = useSyncExternalStore(subscribeHistory, getHistoryVersion);
  const tickers = (account.holdings ?? []).map((h) => h.ticker?.toUpperCase()).filter((t): t is string => !!t);
  const tickerKey = tickers.join(',');
  const { points: all } = useMemo(
    () =>
      portfolioSeries(
        account,
        Object.fromEntries(tickerKey.split(',').filter(Boolean).map((t) => [t, cachedHistory(t)])),
        new Date().toISOString().slice(0, 10),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [account, tickerKey, version],
  );
  const [period, setPeriod] = useState<Period>('1y');
  const [hover, setHover] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();

  const points = useMemo(() => {
    if (all.length === 0) return all;
    const from = toDate(all.at(-1)!.date);
    from.setUTCMonth(from.getUTCMonth() - MONTHS[period]);
    const iso = from.toISOString().slice(0, 10);
    const cut = all.filter((p) => p.date >= iso);
    return cut.length >= 2 ? cut : all.slice(-2);
  }, [all, period]);

  if (all.length < 2) {
    return (
      <p className="rounded-2xl bg-surface p-4 text-[12px] text-muted shadow-card">
        La courbe apparaîtra quand une ligne sera reliée à tes relevés et suivie en bourse (cours automatique).
      </p>
    );
  }

  const last = points.at(-1)!;
  const first = points[0]!;
  const shown = hover !== null ? points[hover]! : last;
  const lo = Math.min(...points.map((p) => Math.min(p.value, p.invested)));
  const hi = Math.max(...points.map((p) => Math.max(p.value, p.invested)));
  const step = niceStep(hi - lo || hi || 1);
  const y0 = Math.max(0, Math.floor(lo / step) * step);
  const y1 = Math.ceil(hi / step) * step || step;
  const ticks: number[] = [];
  for (let v = y0; v <= y1 + step / 2; v += step) ticks.push(v);

  const w = Math.max(width, 200);
  const innerW = w - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - ((v - y0) / (y1 - y0 || 1)) * innerH;
  const path = (key: keyof Omit<SeriesPoint, 'date'>) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  const area = `${path('value')}L${x(points.length - 1).toFixed(1)},${(PAD.top + innerH).toFixed(1)}L${x(0).toFixed(1)},${(PAD.top + innerH).toFixed(1)}Z`;
  // Repères de mois en bas, sans chevauchement.
  const monthTicks = points
    .map((p, i) => ({ i, d: toDate(p.date) }))
    .filter(({ i, d }) => i > 0 && d.getUTCMonth() !== toDate(points[i - 1]!.date).getUTCMonth());
  const every = Math.max(1, Math.ceil(monthTicks.length / Math.max(1, Math.floor(innerW / 56))));
  const gain = shown.value - shown.invested;
  const change = last.value - first.value - (last.invested - first.invested);

  const pick = (clientX: number, rect: DOMRect) => {
    const rel = (clientX - rect.left - PAD.left) / innerW;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(rel * (points.length - 1)))));
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-card" aria-label="Évolution de tes lignes">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[12px] font-bold text-muted">{hover !== null ? dayFmt.format(toDate(shown.date)) : 'Valeur de tes lignes'}</p>
          <p className="tabular text-[22px] leading-tight font-extrabold">{formatEUR(shown.value)}</p>
          <p className="tabular text-[12px] font-bold" style={{ color: gain >= 0 ? 'var(--income)' : 'var(--danger)' }}>
            {formatSigned(gain)} · {formatPct(shown.invested > 0 ? gain / shown.invested : null)}
            <span className="font-semibold text-muted"> sur {formatEUR(shown.invested)} investis</span>
          </p>
        </div>
        {hover === null && (
          <p className="tabular shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-muted">
            Période : {formatSigned(change)}
          </p>
        )}
      </div>

      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={w}
            height={H}
            role="img"
            aria-label={`Valeur de ${formatEUR(first.value)} à ${formatEUR(last.value)}, pour ${formatEUR(last.invested)} investis`}
            className="touch-pan-y select-none"
            onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setHover(null)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
                <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="fill-muted text-[10px] font-semibold tabular">
                  {formatEURRound(t)}
                </text>
              </g>
            ))}
            {monthTicks
              .filter((_, k) => k % every === 0)
              .map(({ i, d }) => (
                <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted text-[10px] font-semibold">
                  {monthFmt.format(d)}
                </text>
              ))}
            <path d={area} fill="color-mix(in srgb, var(--accent) 10%, transparent)" />
            <path d={path('invested')} fill="none" stroke="var(--muted)" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
            <path d={path('value')} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--ink)" strokeOpacity={0.25} strokeWidth={1} />
                <circle cx={x(hover)} cy={y(shown.invested)} r={4} fill="var(--muted)" stroke="var(--surface)" strokeWidth={2} />
                <circle cx={x(hover)} cy={y(shown.value)} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}
            {hover === null && <circle cx={x(points.length - 1)} cy={y(last.value)} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />}
          </svg>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-3 text-[11px] font-bold text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-accent" aria-hidden="true" /> Valeur
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="16" height="2" aria-hidden="true">
              <line x1="0" x2="16" y1="1" y2="1" stroke="var(--muted)" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
            Investi
          </span>
        </div>
        <div className="w-[200px]">
          <Segmented<Period>
            label="Période"
            options={[
              { id: '1m', label: '1M' },
              { id: '3m', label: '3M' },
              { id: '6m', label: '6M' },
              { id: '1y', label: '1A' },
            ]}
            value={period}
            onChange={(p) => {
              setPeriod(p);
              setHover(null);
            }}
          />
        </div>
      </div>
    </section>
  );
}
