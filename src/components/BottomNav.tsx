import { Home, PieChart, Plus, Settings, TrendingUp, type LucideIcon } from 'lucide-react';

export type Tab = 'accueil' | 'budget' | 'patrimoine' | 'compte';

export const ITEMS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'accueil', label: 'Accueil', icon: Home },
  { id: 'budget', label: 'Budget', icon: PieChart },
  { id: 'patrimoine', label: 'Patrimoine', icon: TrendingUp },
  { id: 'compte', label: 'Réglages', icon: Settings },
];

interface Props {
  tab: Tab;
  onTab: (t: Tab) => void;
  onAdd: () => void;
}

/** Barre d'onglets flottante avec le bouton « + » au centre. */
export function BottomNav({ tab, onTab, onAdd }: Props) {
  const item = ({ id, label, icon: Icon }: (typeof ITEMS)[number]) => {
    const active = tab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onTab(id)}
        aria-current={active ? 'page' : undefined}
        className={`press flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 text-[11px] ${
          active ? 'font-bold text-ink' : 'font-semibold text-muted'
        }`}
      >
        <Icon key={active ? 'on' : 'off'} size={22} strokeWidth={active ? 2.4 : 2} className={active ? 'tab-pop' : undefined} aria-hidden="true" />
        {label}
      </button>
    );
  };

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md px-3 md:max-w-xl lg:hidden"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex h-[68px] items-center justify-around rounded-3xl bg-surface shadow-float">
        {ITEMS.slice(0, 2).map(item)}
        <button
          type="button"
          onClick={onAdd}
          aria-label="Ajouter"
          className="press flex size-[52px] items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_6px_16px_rgb(16_163_127/0.35)]"
        >
          <Plus size={24} strokeWidth={2.6} aria-hidden="true" />
        </button>
        {ITEMS.slice(2).map(item)}
      </div>
    </nav>
  );
}
