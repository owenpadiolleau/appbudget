import { useState } from 'react';
import { Field } from '../../components/ui/Field';
import { Sheet } from '../../components/ui/Sheet';
import { formatEUR } from '../../lib/format';
import { parseAmount } from '../../lib/parse';

interface Props {
  balance: number;
  onClose: () => void;
  onSave: (actual: number) => void;
}

/** Recaler le compte courant sur le solde affiché par la banque. */
export function CheckingSheet({ balance, onClose, onSave }: Props) {
  const [v, setV] = useState(String(balance).replace('.', ','));
  const parsed = parseAmount(v);
  return (
    <Sheet label="Compte courant" onClose={onClose}>
      <form
        className="flex flex-col gap-4 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed !== null) onSave(parsed);
        }}
      >
        <div className="text-center">
          <h2 className="text-[18px] font-extrabold">Compte courant</h2>
          <p className="mt-1 text-[13px] text-muted">
            Calculé par l’app : {formatEUR(balance)}. Si ta banque affiche un autre montant, saisis-le ici : l’app se recale dessus.
          </p>
        </div>
        <Field label="Solde réel aujourd’hui" value={v} onChange={setV} inputMode="decimal" suffix="€" autoFocus onFocus={(e) => e.target.select()} />
        <button type="submit" disabled={parsed === null} className="press min-h-12 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink disabled:opacity-40">
          Recaler le solde
        </button>
      </form>
    </Sheet>
  );
}
