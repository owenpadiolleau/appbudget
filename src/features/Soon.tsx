import { Hammer } from 'lucide-react';
import { Card } from '../components/ui/Card';

/** Écran temporaire pour les onglets pas encore construits. */
export function Soon({ title, step }: { title: string; step: string }) {
  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="rise px-1 pt-2 text-[24px] font-extrabold tracking-tight">{title}</h1>
      <Card className="rise flex flex-col items-center gap-3 px-6 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-surface-2 text-muted">
          <Hammer size={24} aria-hidden="true" />
        </span>
        <p className="text-[15px] font-bold">En construction</p>
        <p className="text-[13px] text-muted">Cet écran arrive à {step}.</p>
      </Card>
    </div>
  );
}
