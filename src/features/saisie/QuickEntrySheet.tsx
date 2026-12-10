import { CalendarDays, ChevronLeft, ChevronRight, Delete, PenLine, Repeat } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { accountIcon } from '../../data/accountIcons';
import { EXPENSE_FAMILIES, INCOME_CATEGORIES, findCategory, type Category } from '../../data/categories';
import { Sheet } from '../../components/ui/Sheet';
import { Tile } from '../../components/ui/Tile';
import { accountValue, canReceiveSaving, recentCategories, type Transaction, type TxType } from '../../lib/finance';
import { formatEURRound } from '../../lib/format';
import { keypadValue, pressKey, type Key } from '../../lib/keypad';
import { useApp } from '../../store/useApp';

interface Props {
  onClose: () => void;
  onSaved: (tx: Transaction, previous?: Transaction) => void;
  /** Opération stockée à modifier (absente = nouvelle saisie). */
  editing?: Transaction;
  /** Type choisi dans le menu + (Dépense par défaut). */
  initialMode?: TxType;
}

const MODES: { id: TxType; label: string; color: string }[] = [
  { id: 'expense', label: 'Dépense', color: 'var(--ink)' },
  { id: 'income', label: 'Revenu', color: 'var(--income)' },
  { id: 'saving', label: 'Épargne', color: 'var(--saving)' },
];
/** En mode Épargne : verser (vers le compte) ou retirer (vers le compte courant). */
const isSavingMode = (m: TxType) => m === 'saving' || m === 'withdrawal';

const DEFAULT_RECENTS = ['supermarche', 'restaurants', 'carburant', 'sorties'];
const KEYS: Key[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];

const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toneColor = (tone: string) => `var(--tone-${tone})`;

/** Feuille de saisie rapide : montant au clavier intégré, puis un toucher sur une catégorie. */
export function QuickEntrySheet({ onClose, onSaved, editing, initialMode }: Props) {
  const data = useApp((s) => s.data);
  const add = useApp((s) => s.add);
  const update = useApp((s) => s.update);

  const today = isoLocal(new Date());
  const yesterday = isoLocal(new Date(Date.now() - 86_400_000));

  const [mode, setMode] = useState<TxType>(editing?.type ?? initialMode ?? 'expense');
  const [amount, setAmount] = useState(editing ? String(editing.amount).replace('.', ',') : '');
  const [date, setDate] = useState(editing?.date ?? today);
  const [recurring, setRecurring] = useState(editing?.recurring ?? false);
  const [note, setNote] = useState(editing?.note ?? '');
  const [noteOpen, setNoteOpen] = useState(Boolean(editing?.note));
  const [showAll, setShowAll] = useState(false);
  const [shake, setShake] = useState(0);
  // En modification, la première touche remplace le montant au lieu de le compléter.
  const [touched, setTouched] = useState(!editing);
  const press = (k: Key) => {
    setTouched(true);
    setAmount((a) => pressKey(touched || k === 'back' ? a : '', k));
  };
  const pressRef = useRef(press);
  pressRef.current = press;

  const value = keypadValue(amount);
  const modeColor = isSavingMode(mode) ? 'var(--saving)' : (MODES.find((m) => m.id === mode)?.color ?? 'var(--ink)');

  // Sur ordi : chiffres, virgule, retour arrière et Échap au clavier physique.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (/^[0-9]$/.test(e.key)) pressRef.current(e.key as Key);
      else if (e.key === ',' || e.key === '.') pressRef.current(',');
      else if (e.key === 'Backspace') pressRef.current('back');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!data) return null;

  const save = (category: string, name: string, targetAccountId?: string) => {
    if (value <= 0) {
      setShake((n) => n + 1);
      return;
    }
    const tx: Transaction = {
      id: editing?.id ?? crypto.randomUUID(),
      type: mode,
      name,
      category,
      amount: value,
      date,
      ...(recurring && !isSavingMode(mode) ? { recurring: true } : {}),
      ...(targetAccountId ? { targetAccountId } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    if (editing) update(editing.id, tx);
    else add(tx);
    onSaved(tx, editing);
  };

  /** En modification : garder la catégorie (ou le compte) actuelle. */
  const saveSameCategory = () => {
    if (!editing) return;
    if (mode !== editing.type) {
      setShake((n) => n + 1);
      return;
    }
    save(editing.category, editing.name, editing.targetAccountId);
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
    <Sheet label={editing ? "Modifier l’opération" : "Ajouter une opération"} onClose={onClose}>
        <div className="flex justify-center gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                setShowAll(false);
              }}
              aria-pressed={mode === m.id || (m.id === 'saving' && isSavingMode(mode))}
              className={`press min-h-10 rounded-full px-4 text-[13px] ${
                mode === m.id || (m.id === 'saving' && isSavingMode(mode)) ? 'bg-selected font-bold text-selected-ink' : 'bg-surface-2 font-semibold text-muted'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2">
          <div
            key={shake}
            className={`tabular font-display text-[48px] leading-none font-extrabold tracking-tight ${shake ? 'shake' : ''}`}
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
            {!isSavingMode(mode) && (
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
            className="h-9 w-full rounded-full bg-surface-2 px-4 text-center text-[16px] text-ink placeholder:text-muted focus:ring-2 focus:ring-accent focus:outline-none"
          />
          )}
        </div>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <p className="pb-2 text-[12px] font-bold text-muted">
            {editing ? 'Ou touche une autre catégorie' : value > 0 ? 'Touche une catégorie pour enregistrer' : 'Tape le montant, puis touche une catégorie'}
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

          {isSavingMode(mode) && savingTargets.length > 0 && (
            <div className="mb-2 flex gap-1.5">
              {(['saving', 'withdrawal'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={`press min-h-8 rounded-full px-3 text-[12px] font-bold ${mode === m ? 'bg-saving text-surface' : 'bg-surface-2 text-muted'}`}
                >
                  {m === 'saving' ? 'Mettre de côté' : 'Reprendre de l’épargne'}
                </button>
              ))}
            </div>
          )}
          {isSavingMode(mode) &&
            (savingTargets.length > 0 ? (
              <div className="grid grid-cols-4 gap-2">
                {savingTargets.map((a) => (
                  <Tile
                    key={a.id}
                    icon={accountIcon(a.icon)}
                    label={a.name}
                    sub={formatEURRound(accountValue(a))}
                    color={a.kind === 'precaution' ? 'var(--precaution)' : 'var(--saving)'}
                    onClick={() => save('epargne', `${mode === 'withdrawal' ? 'Depuis' : 'Vers'} ${a.name}`, a.id)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-surface-2 p-4 text-center text-[13px] text-muted">
                Ajoute d'abord un livret ou un PEA dans l'onglet Patrimoine.
              </p>
            ))}
        </div>

        {editing && !showAll && (
          <button
            type="button"
            onClick={saveSameCategory}
            className="press min-h-12 shrink-0 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink"
          >
            Enregistrer
          </button>
        )}

        {!showAll && (
          <div className="grid grid-cols-3 gap-2">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => press(k)}
                aria-label={k === 'back' ? 'Effacer' : k === ',' ? 'Virgule' : k}
                className="press flex h-12 items-center justify-center rounded-2xl bg-surface-2 text-[22px] font-bold"
              >
                {k === 'back' ? <Delete size={22} aria-hidden="true" /> : k}
              </button>
            ))}
          </div>
        )}
    </Sheet>
  );
}
