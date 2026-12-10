import { Bitcoin, Landmark, Leaf, PiggyBank, Shield, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Field } from '../../components/ui/Field';
import { Segmented } from '../../components/ui/Segmented';
import { Sheet } from '../../components/ui/Sheet';
import { accountValue, isPortfolio, type Account } from '../../lib/finance';
import { parseAmount } from '../../lib/parse';

type AccountType = 'epargne' | 'placement' | 'bourse';

const TYPES = [
  { id: 'epargne', label: 'Épargne' },
  { id: 'placement', label: 'Placement' },
  { id: 'bourse', label: 'Bourse' },
] as const;

const TYPE_HINT: Record<AccountType, string> = {
  epargne: 'Livret A, LDDS, LEP… : tu mets à jour le solde.',
  placement: 'Assurance-vie, PER… : tu mets à jour la valeur de temps en temps.',
  bourse: 'PEA, compte-titres, crypto : tu ajoutes tes lignes et leurs cours.',
};

const ICONS = [
  { id: 'piggy-bank', icon: PiggyBank },
  { id: 'leaf', icon: Leaf },
  { id: 'shield', icon: Shield },
  { id: 'trending-up', icon: TrendingUp },
  { id: 'bitcoin', icon: Bitcoin },
  { id: 'landmark', icon: Landmark },
];

const typeOf = (a: Account): AccountType => (isPortfolio(a) ? 'bourse' : a.kind === 'precaution' ? 'epargne' : 'placement');
const toText = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));

interface Props {
  account?: Account;
  onClose: () => void;
  onSave: (account: Account) => void;
  onDelete?: () => void;
}

/** Créer ou modifier un compte d'épargne / de placement. */
export function AccountFormSheet({ account, onClose, onSave, onDelete }: Props) {
  const editing = account !== undefined;
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account ? typeOf(account) : 'epargne');
  const [icon, setIcon] = useState(account?.icon ?? 'piggy-bank');
  const [amount, setAmount] = useState(toText(account ? (isPortfolio(account) ? account.cash : accountValue(account)) : undefined));
  const [goal, setGoal] = useState(toText(account?.goal));
  const [number, setNumber] = useState(account?.number ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const submit = () => {
    const value = amount.trim() === '' ? 0 : parseAmount(amount);
    const goalValue = goal.trim() === '' ? undefined : parseAmount(goal);
    if (!name.trim()) return setError('Donne un nom à ton compte.');
    if (value === null || value < 0) return setError('Le montant n’est pas valide.');
    if (goalValue === null || (goalValue !== undefined && goalValue <= 0)) return setError('L’objectif n’est pas valide.');

    const base: Account = {
      id: account?.id ?? crypto.randomUUID(),
      name: name.trim(),
      icon,
      kind: type === 'epargne' ? 'precaution' : 'invest',
      owner: account?.owner ?? 'me',
    };
    if (goalValue !== undefined) base.goal = goalValue;
    const digits = number.replace(/\D/g, '');
    if (digits) base.number = digits;
    if (type === 'bourse') {
      base.cash = value;
      base.holdings = account?.holdings ?? [];
    } else {
      base.value = value;
    }
    onSave(base);
  };

  return (
    <Sheet label={editing ? 'Modifier le compte' : 'Nouveau compte'} onClose={onClose}>
      <form
        className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1 pt-1 pb-1"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 className="text-center text-[18px] font-extrabold">{editing ? 'Modifier le compte' : 'Nouveau compte'}</h2>

        <Field label="Nom" value={name} onChange={setName} placeholder="Livret A, PEA, Assurance-vie…" maxLength={40} autoFocus={!editing} />

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold">Type</span>
          <Segmented label="Type de compte" options={TYPES} value={type} onChange={setType} />
          <p className="text-[12px] text-muted">{TYPE_HINT[type]}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold">Icône</span>
          <div className="flex justify-between gap-2" role="radiogroup" aria-label="Icône">
            {ICONS.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={icon === id}
                aria-label={id}
                onClick={() => setIcon(id)}
                className={`press flex size-12 items-center justify-center rounded-full ${
                  icon === id ? 'bg-selected text-selected-ink' : 'bg-surface-2 text-muted'
                }`}
              >
                <Icon size={20} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <Field
          label={type === 'bourse' ? 'Liquidités (argent pas encore investi)' : editing ? 'Solde actuel' : 'Solde de départ'}
          value={amount}
          onChange={setAmount}
          inputMode="decimal"
          placeholder="0"
          suffix="€"
        />
        <Field label="Objectif (facultatif)" value={goal} onChange={setGoal} inputMode="decimal" placeholder="Ex. 10 000" suffix="€" />

        <Field
          label="N° de compte (facultatif)"
          value={number}
          onChange={setNumber}
          inputMode="numeric"
          placeholder="Ex. 12345678901"
          maxLength={34}
          hint="Il figure sur tes relevés. Sert à reconnaître tes virements quand tu importes un relevé."
        />

        {error && <p className="text-[13px] font-semibold text-danger">{error}</p>}

        <button type="submit" className="press min-h-12 shrink-0 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink">
          {editing ? 'Enregistrer' : 'Créer le compte'}
        </button>

        {onDelete &&
          (confirmDelete ? (
            <div className="flex flex-col gap-2">
              <p className="text-center text-[12px] text-muted">Le compte disparaît. Les virements déjà faits restent dans ton budget.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmDelete(false)} className="press min-h-11 flex-1 rounded-2xl bg-surface-2 text-[13px] font-bold">
                  Garder
                </button>
                <button type="button" onClick={onDelete} className="press min-h-11 flex-1 rounded-2xl bg-danger text-[13px] font-bold text-danger-ink">
                  Supprimer
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="press min-h-11 shrink-0 text-[13px] font-bold text-danger">
              Supprimer ce compte
            </button>
          ))}
      </form>
    </Sheet>
  );
}
