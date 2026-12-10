import { ArrowDownLeft, ArrowUpRight, FileUp, PiggyBank, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { Sheet } from '../../components/ui/Sheet';
import type { TxType } from '../../lib/finance';
import { ACCEPTED_FILES } from '../../lib/import';

interface Props {
  onClose: () => void;
  onEntry: (mode: TxType) => void;
  onFile: (file: File) => void;
}

const ENTRIES: { mode: TxType; label: string; hint: string; icon: LucideIcon; color: string }[] = [
  { mode: 'expense', label: 'Dépense', hint: 'Courses, resto…', icon: ArrowUpRight, color: 'var(--expense)' },
  { mode: 'income', label: 'Revenu', hint: 'Salaire, aide…', icon: ArrowDownLeft, color: 'var(--income)' },
  { mode: 'saving', label: 'Épargne', hint: 'Vers un livret…', icon: PiggyBank, color: 'var(--saving)' },
];

/** Menu du bouton + : déposer un relevé (reconnu tout seul) ou saisir une opération. */
export function AddMenuSheet({ onClose, onEntry, onFile }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <Sheet label="Ajouter" onClose={onClose}>
      <h2 className="pt-1 text-center text-[18px] font-extrabold">Ajouter</h2>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
        className={`press flex items-center gap-4 rounded-card border-2 border-dashed px-4 py-5 text-left transition-colors ${
          over ? 'border-accent bg-accent/10' : 'border-line bg-surface-2'
        }`}
      >
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink">
          <FileUp size={26} aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[16px] font-extrabold">Déposer un relevé</span>
          <span className="text-[12px] text-muted">PDF, CSV ou OFX. L'app reconnaît seule le compte courant, le Livret A ou le PEA.</span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_FILES}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
      <p className="pt-1 text-[12px] font-bold text-muted">Ou saisir à la main</p>
      <div className="grid grid-cols-3 gap-2 pb-1">
        {ENTRIES.map(({ mode, label, hint, icon: Icon, color }) => (
          <button
            key={mode}
            type="button"
            onClick={() => onEntry(mode)}
            className="press flex flex-col items-start gap-2 rounded-2xl bg-surface-2 p-3 text-left"
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-surface" style={{ color }}>
              <Icon size={18} strokeWidth={2.4} aria-hidden="true" />
            </span>
            <span className="text-[14px] font-extrabold">{label}</span>
            <span className="text-[11px] leading-tight text-muted">{hint}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
