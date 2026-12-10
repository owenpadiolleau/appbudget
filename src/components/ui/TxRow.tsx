import { CircleDashed, Repeat } from 'lucide-react';
import { findCategory } from '../../data/categories';
import { formatDay } from '../../lib/dates';
import { checkingEffect, type Transaction } from '../../lib/finance';
import { formatSigned } from '../../lib/format';

const toneVar = (tone: string) => (tone === 'income' ? 'var(--income)' : tone === 'saving' ? 'var(--saving)' : `var(--tone-${tone})`);

/** Une opération : pastille d'icône, libellé, date, montant signé. */
interface Props {
  tx: Transaction;
  onClick?: (tx: Transaction) => void;
  /** Masquer la date (quand la liste est déjà groupée par jour). */
  hideDate?: boolean;
}

export function TxRow({ tx, onClick, hideDate = false }: Props) {
  const found = findCategory(tx.category);
  const Icon = found?.category.icon ?? CircleDashed;
  const color = toneVar(found?.tone ?? 'blue');
  const signed = checkingEffect(tx);
  const amountColor =
    tx.type === 'income' ? 'text-income' : tx.type === 'saving' || tx.type === 'withdrawal' ? 'text-saving' : 'text-ink';

  const content = (
    <>
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full"
        style={{ background: `color-mix(in srgb, ${color} 13%, var(--surface))`, color }}
      >
        <Icon size={19} strokeWidth={2} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-bold">{tx.name}</div>
        <div className="flex items-center gap-1 overflow-hidden text-[12px] whitespace-nowrap text-muted">
          <span className="truncate">{hideDate ? tx.note : formatDay(tx.date)}</span>
          {tx.recurring && (
            <>
              {(!hideDate || tx.note) && <span aria-hidden="true">·</span>}
              <Repeat size={11} className="shrink-0" aria-hidden="true" /> <span className="shrink-0">chaque mois</span>
            </>
          )}
        </div>
      </div>
      <div className={`tabular shrink-0 text-[15px] font-extrabold whitespace-nowrap ${amountColor}`}>{formatSigned(signed)}</div>
    </>
  );
  const cls = 'flex min-h-14 w-full items-center gap-3 py-1.5 text-left';
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={() => onClick(tx)} className={`press ${cls}`}>
          {content}
        </button>
      ) : (
        <div className={cls}>{content}</div>
      )}
    </li>
  );
}
