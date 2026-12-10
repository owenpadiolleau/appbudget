import { CalendarDays, CircleDashed, Pencil, Repeat, StickyNote, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '../../components/ui/Sheet';
import { findCategory } from '../../data/categories';
import { checkingEffect, type Transaction } from '../../lib/finance';
import { formatSigned } from '../../lib/format';

interface Props {
  tx: Transaction;
  /** Nom du compte d'épargne visé, s'il y en a un. */
  targetName?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Détail d'une opération, avec Modifier et Supprimer. */
export function TxDetailSheet({ tx, targetName, onClose, onEdit, onDelete }: Props) {
  const [confirm, setConfirm] = useState(false);
  const found = findCategory(tx.category);
  const Icon = found?.category.icon ?? CircleDashed;
  const signed = checkingEffect(tx);
  const color =
    tx.type === 'income' ? 'var(--income)' : tx.type === 'saving' || tx.type === 'withdrawal' ? 'var(--saving)' : 'var(--ink)';

  const row = 'flex min-h-11 items-center gap-3 text-[14px]';

  return (
    <Sheet label="Détail de l’opération" onClose={onClose}>
      <div className="flex flex-col items-center gap-1 pt-2 pb-1 text-center">
        <span className="mb-1 flex size-14 items-center justify-center rounded-full bg-surface-2 text-muted">
          <Icon size={24} aria-hidden="true" />
        </span>
        <span className="text-[15px] font-bold">{tx.name}</span>
        <span className="tabular font-display text-[40px] leading-tight font-extrabold tracking-tight" style={{ color }}>
          {formatSigned(signed)}
        </span>
      </div>

      <div className="flex flex-col rounded-2xl bg-surface-2 px-4 py-1">
        <div className={row}>
          <CalendarDays size={18} className="text-muted" aria-hidden="true" />
          <span className="first-letter:uppercase">{longDate(tx.date)}</span>
        </div>
        {targetName && (
          <div className={row}>
            <CircleDashed size={18} className="text-muted" aria-hidden="true" />
            {tx.type === 'withdrawal' ? 'Depuis' : 'Vers'} {targetName}
          </div>
        )}
        {tx.recurring && (
          <div className={row}>
            <Repeat size={18} className="text-muted" aria-hidden="true" />
            Chaque mois
          </div>
        )}
        {tx.note && (
          <div className={row}>
            <StickyNote size={18} className="text-muted" aria-hidden="true" />
            {tx.note}
          </div>
        )}
      </div>

      {confirm ? (
        <div className="flex flex-col gap-2 pt-1">
          <p className="text-center text-[13px] text-muted">
            {tx.recurring
              ? 'Cette opération revient chaque mois : elle sera supprimée de tous les mois.'
              : 'Supprimer cette opération ?'}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="press min-h-12 flex-1 rounded-2xl bg-surface-2 text-[14px] font-bold">
              Garder
            </button>
            <button type="button" onClick={onDelete} className="press min-h-12 flex-1 rounded-2xl bg-danger text-[14px] font-bold text-danger-ink">
              Supprimer
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => setConfirm(true)}
            className="press flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[14px] font-bold text-danger"
          >
            <Trash2 size={18} aria-hidden="true" /> Supprimer
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="press flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent text-[14px] font-bold text-accent-ink"
          >
            <Pencil size={18} aria-hidden="true" /> Modifier
          </button>
        </div>
      )}
    </Sheet>
  );
}
