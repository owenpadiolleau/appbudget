import { Ban, CircleHelp } from 'lucide-react';
import { Tile } from '../../components/ui/Tile';
import { accountIcon } from '../../data/accountIcons';
import { EXPENSE_FAMILIES, INCOME_CATEGORIES } from '../../data/categories';
import { canReceiveSaving, type Account } from '../../lib/finance';
import type { Answer, Direction } from '../../lib/import';

const toneColor = (tone: string) => `var(--tone-${tone})`;

interface Props {
  direction: Direction;
  accounts: readonly Account[];
  /** Mettre les comptes d'épargne en premier (virement à ton nom). */
  accountsFirst?: boolean;
  onPick: (answer: Answer) => void;
}

/** Choix du classement d'une opération importée : catégorie, compte d'épargne ou « ne pas importer ». */
export function CategoryPicker({ direction, accounts, accountsFirst = false, onPick }: Props) {
  const out = direction === 'out';
  const transferType = out ? 'saving' : 'withdrawal';
  const targets = accounts.filter(canReceiveSaving);

  const savings = (
    <section key="savings">
      <h3 className="pb-1 text-[12px] font-bold text-muted">{out ? 'Virement vers ton épargne' : 'Retour depuis ton épargne'}</h3>
      <div className="grid grid-cols-4 gap-2">
        {targets.map((a) => (
          <Tile
            key={a.id}
            icon={accountIcon(a.icon)}
            label={a.name}
            color={a.kind === 'precaution' ? 'var(--precaution)' : 'var(--saving)'}
            onClick={() => onPick({ type: transferType, category: 'epargne', targetAccountId: a.id })}
          />
        ))}
        <Tile
          icon={CircleHelp}
          label="Autre compte"
          color="var(--saving)"
          onClick={() => onPick({ type: transferType, category: 'epargne' })}
        />
        <Tile
          icon={Ban}
          label="Ignorer"
          color="var(--muted)"
          onClick={() => onPick({ type: transferType, category: 'epargne', ignore: true })}
        />
      </div>
    </section>
  );

  const categories = out ? (
    EXPENSE_FAMILIES.map((f) => (
      <section key={f.id}>
        <h3 className="pb-1 text-[12px] font-bold text-muted">{f.label}</h3>
        <div className="grid grid-cols-4 gap-2">
          {f.categories.map((c) => (
            <Tile key={c.id} icon={c.icon} label={c.label} color={toneColor(f.tone)} onClick={() => onPick({ type: 'expense', category: c.id })} />
          ))}
        </div>
      </section>
    ))
  ) : (
    <section key="income">
      <h3 className="pb-1 text-[12px] font-bold text-muted">Revenus</h3>
      <div className="grid grid-cols-4 gap-2">
        {INCOME_CATEGORIES.map((c) => (
          <Tile key={c.id} icon={c.icon} label={c.label} color="var(--income)" onClick={() => onPick({ type: 'income', category: c.id })} />
        ))}
      </div>
    </section>
  );

  return <div className="flex flex-col gap-3">{accountsFirst ? [savings, categories] : [categories, savings]}</div>;
}
