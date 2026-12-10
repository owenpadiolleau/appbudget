import { ChevronRight } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Ring } from '../../components/ui/Ring';
import { TxRow } from '../../components/ui/TxRow';
import { formatMonth } from '../../lib/dates';
import { addMonths, checkingBalance, currentMonth, monthSummary, netWorth, transactionsForMonth, type Transaction } from '../../lib/finance';
import type { AppData } from '../../store/types';
import { formatEURRound, formatPct, formatSigned } from '../../lib/format';
import type { Tab } from '../../components/BottomNav';

interface Props {
  data: AppData;
  onNavigate: (t: Tab) => void;
  onAdd: () => void;
  onOpenTx: (tx: Transaction) => void;
}

const LEVEL_COLOR = { ok: 'var(--accent)', warn: 'var(--warn)', over: 'var(--danger)' } as const;

export function AccueilScreen({ data, onNavigate, onAdd, onOpenTx }: Props) {
  const { transactions, accounts, checkingStartBalance } = data;
  const month = currentMonth();
  const s = monthSummary(transactions, month);
  const checking = checkingBalance(checkingStartBalance, transactions, month);
  const w = netWorth(accounts, checking, 'me');
  const invested = w.precaution + w.invest;
  const precautionPart = invested > 0 ? w.precaution / invested : 0;
  // Les 4 dernières opérations, même si elles datent des mois précédents (relevé importé).
  const today = new Date().toISOString().slice(0, 10);
  const recent = [0, -1, -2, -3]
    .flatMap((d) => transactionsForMonth(transactions, addMonths(month, d)))
    .filter((t) => t.date <= today)
    .slice(0, 4);
  const costBasis = w.invest - w.marketGain;

  return (
    <div className="flex flex-col gap-3.5">
      <header className="rise flex items-end justify-between px-1 pt-2">
        <div>
          <p className="text-[13px] font-medium text-muted">{formatMonth(month)}</p>
          <h1 className="mt-0.5 text-[24px] font-extrabold tracking-tight">Bonjour</h1>
        </div>
        {data.mode === 'demo' && (
          <button
            type="button"
            onClick={() => onNavigate('compte')}
            className="press min-h-8 rounded-full bg-surface px-3 text-[12px] font-bold text-saving shadow-card"
          >
            Mode exemple
          </button>
        )}
      </header>

      <Card className="rise flex flex-col items-center gap-4 p-5">
        <Ring
          value={s.budgetUsed}
          color={LEVEL_COLOR[s.budgetLevel]}
          label={`Budget consommé à ${formatPct(s.budgetUsed)}`}
        >
          <span className="text-[12px] font-semibold text-muted">Reste à vivre</span>
          <span className="tabular text-[32px] leading-none font-extrabold tracking-tight">
            {formatEURRound(s.remaining)}
          </span>
          <span className="text-[12px] font-bold" style={{ color: LEVEL_COLOR[s.budgetLevel] }}>
            {formatPct(s.budgetUsed)} consommé
          </span>
        </Ring>
        <dl className="grid w-full grid-cols-3">
          {[
            { label: 'Revenus', value: s.income, cls: 'text-income' },
            { label: 'Dépenses', value: s.expenses, cls: 'text-expense' },
            { label: 'Épargné', value: s.savings, cls: 'text-saving' },
          ].map((k, i) => (
            <div key={k.label} className={`text-center ${i === 1 ? 'border-x border-line' : ''}`}>
              <dt className="text-[11px] font-semibold text-muted">{k.label}</dt>
              <dd className={`tabular mt-0.5 text-[16px] font-extrabold ${k.cls}`}>{formatEURRound(k.value)}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <button
        type="button"
        onClick={() => onNavigate('patrimoine')}
        className="press rise flex flex-col gap-3 rounded-card bg-hero p-5 text-left text-hero-ink"
      >
        <div className="flex w-full items-center justify-between">
          <span className="text-[13px] font-semibold text-hero-muted">Patrimoine net</span>
          <ChevronRight size={18} className="text-hero-muted" aria-hidden="true" />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="tabular text-[30px] leading-none font-extrabold tracking-tight">{formatEURRound(w.total)}</span>
          <span className="tabular text-[12px] font-bold text-[#5EE0B5]">
            {formatSigned(w.marketGain)} en bourse
            {costBasis > 0 && ` · ${formatPct(w.marketGain / costBasis)}`}
          </span>
        </div>
        <div className="flex h-1.5 w-full gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
          <div className="rounded-full bg-[#60A5FA]" style={{ flex: precautionPart }} />
          <div className="rounded-full bg-[#A79BFF]" style={{ flex: 1 - precautionPart }} />
        </div>
        <div className="flex gap-4 text-[12px] text-hero-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#60A5FA]" />
            Épargne {formatEURRound(w.precaution)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#A79BFF]" />
            Investi {formatEURRound(w.invest)}
          </span>
        </div>
      </button>

      <Card className="rise px-4 pt-3.5 pb-2">
        <div className="flex items-center justify-between pb-1">
          <h2 className="text-[15px] font-extrabold">Dernières opérations</h2>
          <button
            type="button"
            onClick={() => onNavigate('budget')}
            className="press min-h-11 px-1 text-[13px] font-bold text-income"
          >
            Voir tout
          </button>
        </div>
        {recent.length > 0 ? (
          <ul>
            {recent.map((t) => (
              <TxRow key={t.id} tx={t} onClick={onOpenTx} />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-[14px] font-bold">Aucune opération ce mois-ci</p>
            <button type="button" onClick={onAdd} className="press min-h-10 rounded-full bg-accent px-4 text-[13px] font-bold text-white">
              Ajouter ma première dépense
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
