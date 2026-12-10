import { ChevronRight, FileUp, Plus, Wallet } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { accountIcon } from '../../data/accountIcons';
import { accountGain, accountGainPct, accountValue, checkingBalance, currentMonth, isPortfolio, netWorth, type Account } from '../../lib/finance';
import { formatEURRound, formatPct, formatSigned } from '../../lib/format';
import type { AppData } from '../../store/types';
import { GoalBar } from './GoalBar';
import { CountUp } from '../../components/ui/CountUp';

interface Props {
  data: AppData;
  onOpenAccount: (a: Account) => void;
  onAddAccount: () => void;
  onChecking: () => void;
  onImport: () => void;
}

const OWNER_BADGE = { me: null, joint: 'Joint', partner: 'Partenaire' } as const;

export function PatrimoineScreen({ data, onOpenAccount, onAddAccount, onChecking, onImport }: Props) {
  const checking = checkingBalance(data.checkingStartBalance, data.transactions, currentMonth());
  const w = netWorth(data.accounts, checking, 'me');
  const precaution = data.accounts.filter((a) => a.kind === 'precaution' && a.owner !== 'partner');
  const invest = data.accounts.filter((a) => a.kind === 'invest' && a.owner !== 'partner');
  const costBasis = w.invest - w.marketGain;

  const tiles = [
    { label: 'Épargne', value: w.precaution, color: 'var(--precaution)' },
    { label: 'Investi', value: w.invest, color: 'var(--saving)' },
    { label: 'Courant', value: checking, color: 'var(--accent)' },
  ];

  const group = (title: string, list: Account[]) =>
    list.length > 0 && (
      <Card className="rise px-4 pt-4 pb-2">
        <h2 className="pb-1 text-[17px] font-extrabold">{title}</h2>
        <ul>
          {list.map((a) => {
            const Icon = accountIcon(a.icon);
            const value = accountValue(a);
            const gain = accountGain(a);
            const color = a.kind === 'precaution' ? 'var(--precaution)' : 'var(--saving)';
            const badge = OWNER_BADGE[a.owner];
            return (
              <li key={a.id}>
                <button type="button" onClick={() => onOpenAccount(a)} className="press flex w-full items-center gap-3 py-2.5 text-left">
                  <span
                    className="flex size-11 shrink-0 items-center justify-center rounded-full"
                    style={{ background: `color-mix(in srgb, ${color} 13%, var(--surface))`, color }}
                  >
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-[14px] font-bold">{a.name}</span>
                        {badge && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-muted">{badge}</span>}
                      </span>
                      <span className="tabular text-[15px] font-extrabold">{formatEURRound(value)}</span>
                    </span>
                    {a.goal !== undefined ? (
                      <GoalBar value={value} goal={a.goal} />
                    ) : isPortfolio(a) && (a.holdings?.length ?? 0) > 0 ? (
                      <span className="tabular text-[12px] font-bold" style={{ color: gain >= 0 ? 'var(--income)' : 'var(--danger)' }}>
                        {formatSigned(gain)} · {formatPct(accountGainPct(a))}
                      </span>
                    ) : null}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
    );

  return (
    <div className="stagger flex flex-col gap-3.5">
      <h1 className="rise px-1 pt-2 text-[24px] font-extrabold tracking-tight">Patrimoine</h1>

      <section className="rise flex flex-col gap-4 rounded-card bg-hero p-5 text-hero-ink">
        <div>
          <p className="text-[13px] font-semibold text-hero-muted">Patrimoine net</p>
          <p className="tabular text-[38px] leading-tight font-extrabold tracking-tight"><CountUp value={w.total} format={formatEURRound} /></p>
          {costBasis > 0 && (
            <p className="tabular text-[12px] font-bold text-[#5EE0B5]">
              {formatSigned(w.marketGain)} de plus-value en bourse · {formatPct(w.marketGain / costBasis)}
            </p>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {tiles.map((t) => {
            const inner = (
              <>
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-hero-muted">
                  <span className="size-2 rounded-full" style={{ background: t.color }} />
                  {t.label}
                </span>
                <span className="tabular text-[15px] font-extrabold">{formatEURRound(t.value)}</span>
              </>
            );
            const cls = 'flex flex-col items-start gap-1 rounded-2xl bg-white/8 px-3 py-2.5 text-left';
            return t.label === 'Courant' ? (
              <button key={t.label} type="button" onClick={onChecking} className={`press ${cls}`} aria-label="Recaler le compte courant">
                {inner}
              </button>
            ) : (
              <div key={t.label} className={cls}>
                {inner}
              </div>
            );
          })}
        </div>
      </section>

      {data.accounts.length === 0 ? (
        <Card className="rise flex flex-col items-center gap-3 px-6 py-10 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface-2 text-muted">
            <Wallet size={24} aria-hidden="true" />
          </span>
          <p className="text-[15px] font-bold">Ajoute tes livrets et placements</p>
          <p className="text-[13px] text-muted">Livret A, PEA, assurance-vie… pour voir tout ton argent au même endroit.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
          {group('Épargne de précaution', precaution)}
          {group('Investissements', invest)}
        </div>
      )}

      <div className="rise grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        <button
          type="button"
          onClick={onAddAccount}
          className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent text-[14px] font-bold text-accent-ink"
        >
          <Plus size={18} aria-hidden="true" /> Ajouter un compte
        </button>
        <button
          type="button"
          onClick={onImport}
          className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-surface text-[14px] font-bold shadow-card"
        >
          <FileUp size={18} aria-hidden="true" /> Importer un relevé
        </button>
      </div>
      <p className="-mt-1.5 px-1 text-center text-[12px] text-muted">Relevé de Livret A, PEA ou compte courant : l'app reconnaît le compte toute seule.</p>
    </div>
  );
}
