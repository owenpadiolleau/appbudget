import { FileUp, Plus } from 'lucide-react';
import { Avatar } from '../features/profils/Avatar';
import { activeProfile } from '../store/profiles';
import { useApp } from '../store/useApp';
import { ITEMS, type Tab } from './BottomNav';

interface Props {
  tab: Tab;
  onTab: (t: Tab) => void;
  onAdd: () => void;
  onProfiles: () => void;
}

/** Sur ordi : barre latérale fixe (profil, onglets, bouton Ajouter). */
export function SideNav({ tab, onTab, onAdd, onProfiles }: Props) {
  const index = useApp((s) => s.profiles);
  const profile = activeProfile(index);

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col gap-6 border-r border-line bg-surface px-4 py-6 lg:flex">
      <div className="flex items-center gap-2.5 px-2">
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="size-9 rounded-xl" />
        <span className="text-[15px] leading-tight font-extrabold">
          Budget
          <span className="block text-[12px] font-semibold text-muted">& Patrimoine</span>
        </span>
      </div>

      <button type="button" onClick={onAdd} className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink">
        <Plus size={20} strokeWidth={2.6} aria-hidden="true" /> Ajouter
      </button>

      <nav className="flex flex-col gap-1" aria-label="Navigation">
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`press flex min-h-11 items-center gap-3 rounded-2xl px-3 text-[14px] ${
                active ? 'bg-surface-2 font-bold text-ink' : 'font-semibold text-muted hover:bg-surface-2'
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </nav>

      <p className="mt-auto flex gap-2 px-2 text-[12px] leading-snug text-muted">
        <FileUp size={16} className="shrink-0" aria-hidden="true" />
        Glisse un relevé PDF n'importe où dans la fenêtre pour l'importer.
      </p>

      <button type="button" onClick={onProfiles} className="press flex items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface-2">
        <Avatar profile={profile} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-bold">{profile.name}</span>
          <span className="block text-[12px] text-muted">{index.profiles.length > 1 ? 'Changer de profil' : 'Gérer les profils'}</span>
        </span>
      </button>
    </aside>
  );
}
