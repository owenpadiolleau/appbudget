import { CalendarDays, ChevronLeft, ChevronRight, Delete, PenLine, Repeat } from 'lucide-react';
import { useEffect, useState } from 'react';
import { accountIcon } from '../../data/accountIcons';
import { EXPENSE_FAMILIES, INCOME_CATEGORIES, findCategory, type Category } from '../../data/categories';
import { Tile } from '../../components/ui/Tile';
import { accountValue, canReceiveSaving, recentCategories, type Transaction, type TxType } from '../../lib/finance';
import { formatEURRound } from '../../lib/format';
import { keypadValue, pressKey, type Key } from '../../lib/keypad';
import { useApp } from '../../store/useApp';

interface Props {
  onClose: () => void;
  onSaved: (tx: Transaction) => void;
}

const MODES: { id: TxType; label: string; color: string }[] = [
  { id: 'expense', label: 'Dépense', color: 'var(--ink)' },
  { id: 'income', label: 'Revenu', color: 'var(--income)' },
  { id: 'saving', label: 'Épargne', color: 'var(--saving)' },
];

const DEFAULT_RECENTS = ['supermarche', 'restaurants', 'carburant', 'sorties'];
const KEYS: Key[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];

const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toneColor = (tone: string) => `var(--tone-${tone})`;

/** Feuille de saisie rapide : montant au clavier intégré, puis un toucher sur une catégorie. */
export function QuickEntrySheet({ onClose, onSaved }: Props) {
  const data = useApp((s) => s.data);
  const add = useApp((s) => s.add);

  const today = isoLocal(new Date());
  const yesterday = isoLocal(new Date(Date.now() - 86_400_000));

  const [mode, setMode] = useState<TxType>('expense');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [recurring, setRecurring] = useState(false);
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [shake, setShake] = useState(0);

  const value = keypadValue(amount);
  const modeColor = MODES.find((m) => m.id === mode)?.color ?? 'var(--ink)';

  // Sur ordi : chiffres, virgule, retour arrière et Échap au clavier physique.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') onClose();
      else if (/^[0-9]$/.test(e.key)) setAmount((a) => pressKey(a, e.key as Key));
      else if (e.key === ',' || e.key === '.') setAmount((a) => pressKey(a, ','));
      else if (e.key === 'Backspace') setAmount((a) => pressKey(a, 'back'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Bloque le défilement de la page derrière la feuille.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  if (!data) return null;

  const save = (category: string, name: string, targetAccountId?: string) => {
    if (value <= 0) {
      setShake((n) => n + 1);
      return;
    }
    const tx: Transaction = {
      id: crypto.randomUUID(),
      type: mode,
      name,
      category,
      amount: value,
      date,
      ...(recurring && mode !== 'saving' ? { recurring: true } : {}),
      ...(targetAccountId ? { targetAccountId } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    add(tx);
    onSaved(tx);
  };

  const pickCategory = (c: Category) => save(c.id, c.label);

  const recents = [...recentCategories(data.transactions, 'expense'), ...DEFAULT_RECENTS]
    .filter((id, i, arr) => arr.indexOf(id) === i)
    .slice(0, 4)
    .map((id) => findCategory(id))
    .filter((x) => x !== undefined);

  const savingTargets = data.accounts.filter(canReceiveSaving);

  const chip = (active: boolean) =>
    `press flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold ${
      active ? 'bg-selected text-selected-ink' : 'bg-surface-2 text-muted'
    }`;

  const otherDate = date !== today && date !== yesterday;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Ajouter une opération">
      <button type="button" aria-label="Fermer" onClick={onClose} className="fade-in absolute inset-0 bg-[#0E1A2B]/40" />
      <div
        className="sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[94dvh] max-w-md flex-col gap-2.5 rounded-t-[32px] bg-surface px-5 pt-2.5"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="h-[5px] w-10 self-center rounded-full bg-line" />

        <div className="flex justify-center gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                setShowAll(false);
              }}
              aria-pressed={mode === m.id}
              className={`press min-h-10 rounded-full px-4 text-[13px] ${
                mode === m.id ? 'bg-selected font-bold text-selected-ink' : 'bg-surface-2 font-semibold text-muted'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2">
          <div
            key={shake}
            className={`tabular text-[48px] leading-none font-extrabold tracking-tight ${shake ? 'shake' : ''}`}
            style={{ color: amount ? modeColor : 'var(--muted)' }}
            aria-live="polite"
          >
            {amount || '0'} €
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            <button type="button" className={chip(date === today)} onClick={() => setDate(today)}>
              Aujourd'hui
            </button>
            <button type="button" className={chip(date === yesterday)} onClick={() => setDate(yesterday)}>
              Hier
            </button>
            <label className={`${chip(otherDate)} relative cursor-pointer`}>
              <CalendarDays size={14} aria-hidden="true" />
              {otherDate ? new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : 'Date'}
              <input
                type="date"
                value={date}
                max={today}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Choisir une date"
              />
            </label>
            {mode !== 'saving' && (
              <button type="button" className={chip(recurring)} onClick={() => setRecurring((r) => !r)} aria-pressed={recurring}>
                <Repeat size={14} aria-hidden="true" />
                Chaque mois
              </button>
            )}
            {!noteOpen && (
              <button type="button" className={chip(note !== '')} onClick={() => setNoteOpen(true)}>
                <PenLine size={14} aria-hidden="true" />
                Note
              </button>
            )}
          </div>
          {noteOpen && (
          <input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ajouter une note"
            maxLength={80}
            className="h-9 w-full rounded-full bg-surface-2 px-4 text-center text-[13px] text-ink placeholder:text-muted focus:ring-2 focus:ring-accent focus:outline-none"
          />
          )}
        </div>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <p className="pb-2 text-[12px] font-bold text-muted">
            {value > 0 ? 'Touche une catégorie pour enregistrer' : 'Tape le montant, puis touche une catégorie'}
          </p>

          {mode === 'expense' && !showAll && (
            <>
              <div className="grid grid-cols-4 gap-2">
                {recents.map(({ category, tone }) => (
                  <Tile key={category.id} icon={category.icon} label={category.label} color={toneColor(tone)} onClick={() => pickCategory(category)} />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="press mt-2 flex min-h-11 w-full items-center justify-center gap-1 rounded-2xl border border-line text-[13px] font-bold"
              >
                Toutes les catégories <ChevronRight size={16} aria-hidden="true" />
              </button>
            </>
          )}

          {mode === 'expense' && showAll && (
            <div className="flex flex-col gap-3 pb-2">
              <button type="button" onClick={() => setShowAll(false)} className="press flex min-h-9 items-center gap-1 self-start text-[13px] font-bold text-income">
                <ChevronLeft size={16} aria-hidden="true" /> Revenir au clavier
              </button>
              {EXPENSE_FAMILIES.map((f) => (
                <section key={f.id}>
                  <h3 className="pb-1 text-[12px] font-bold text-muted">{f.label}</h3>
                  <div className="grid grid-cols-4 gap-2">
                    {f.categories.map((c) => (
                      <Tile key={c.id} icon={c.icon} label={c.label} color={toneColor(f.tone)} onClick={() => pickCategory(c)} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {mode === 'income' && (
            <div className="grid grid-cols-4 gap-2">
              {INCOME_CATEGORIES.map((c) => (
                <Tile key={c.id} icon={c.icon} label={c.label} color="var(--income)" onClick={() => pickCategory(c)} />
              ))}
            </div>
          )}

          {mode === 'saving' &&
            (savingTargets.length > 0 ? (
              <div className="grid grid-cols-4 gap-2">
                {savingTargets.map((a) => (
                  <Tile
                    key={a.id}
                    icon={accountIcon(a.icon)}
                    label={a.name}
                    sub={formatEURRound(accountValue(a))}
                    color={a.kind === 'precaution' ? 'var(--precaution)' : 'var(--saving)'}
                    onClick={() => save('epargne', `Vers ${a.name}`, a.id)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-surface-2 p-4 text-center text-[13px] text-muted">
                Ajoute d'abord un livret ou un PEA. L'onglet Patrimoine arrive à l'étape 4.
              </p>
            ))}
        </div>

        {!showAll && (
          <div className="grid grid-cols-3 gap-2">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setAmount((a) => pressKey(a, k))}
                aria-label={k === 'back' ? 'Effacer' : k === ',' ? 'Virgule' : k}
                className="press flex h-12 items-center justify-center rounded-2xl bg-surface-2 text-[22px] font-bold"
              >
                {k === 'back' ? <Delete size={22} aria-hidden="true" /> : k}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
