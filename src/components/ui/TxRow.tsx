import { CircleDashed, Repeat } from 'lucide-react';
import { findCategory } from '../../data/categories';
import { formatDay } from '../../lib/dates';
import type { Transaction } from '../../lib/finance';
import { formatSigned } from '../../lib/format';

const toneVar = (tone: string) => (tone === 'income' ? 'var(--income)' : tone === 'saving' ? 'var(--saving)' : `var(--tone-${tone})`);

/** Une opération : pastille d'icône, libellé, date, montant signé. */
export function TxRow({ tx }: { tx: Transaction }) {
  const found = findCategory(tx.category);
  const Icon = found?.category.icon ?? CircleDashed;
  const color = toneVar(found?.tone ?? 'blue');
  const signed = tx.type === 'income' ? tx.amount : -tx.amount;
  const amountColor = tx.type === 'income' ? 'text-income' : tx.type === 'saving' ? 'text-saving' : 'text-ink';

  return (
    <li className="flex min-h-14 items-center gap-3 py-1.5">
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full"
        style={{ background: `color-mix(in srgb, ${color} 13%, var(--surface))`, color }}
      >
        <Icon size={19} strokeWidth={2} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-bold">{tx.name}</div>
        <div className="flex items-center gap-1 text-[12px] text-muted">
          {formatDay(tx.date)}
          {tx.recurring && (
            <>
              <span aria-hidden="true">·</span>
              <Repeat size={11} aria-hidden="true" /> chaque mois
            </>
          )}
        </div>
      </div>
      <div className={`tabular text-[15px] font-extrabold ${amountColor}`}>{formatSigned(signed)}</div>
    </li>
  );
}
