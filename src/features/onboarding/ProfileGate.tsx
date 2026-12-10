import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../store/useApp';
import { Avatar } from '../profils/Avatar';
import { ProfileSheet } from '../profils/ProfileSheet';

/** À l'ouverture de l'app, s'il y a plusieurs profils : « Qui est là ? ». */
export function ProfileGate() {
  const index = useApp((s) => s.profiles);
  const pick = useApp((s) => s.pickProfile);
  const [manage, setManage] = useState(false);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-8 safe-top px-6 pb-12">
      <div className="rise flex flex-col items-center gap-1.5 text-center">
        <h1 className="text-[30px] leading-tight font-extrabold tracking-tight">Qui est là ?</h1>
        <p className="text-[14px] text-muted">Chacun retrouve son budget et ses comptes.</p>
      </div>
      <div className="grid w-full grid-cols-2 gap-3">
        {index.profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => void pick(p.id)}
            className="press rise flex flex-col items-center gap-2.5 rounded-card bg-surface p-5 shadow-card"
          >
            <Avatar profile={p} size={80} />
            <span className="max-w-full truncate text-[16px] font-extrabold">{p.name}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setManage(true)}
          className="press rise flex flex-col items-center justify-center gap-2.5 rounded-card border-2 border-dashed border-line p-5 text-muted"
        >
          <span className="flex size-20 items-center justify-center rounded-full bg-surface-2">
            <Plus size={28} aria-hidden="true" />
          </span>
          <span className="text-[14px] font-bold">Gérer</span>
        </button>
      </div>
      {manage && <ProfileSheet onClose={() => setManage(false)} />}
    </div>
  );
}
