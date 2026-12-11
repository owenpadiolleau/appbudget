import { ChevronLeft, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface Props {
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** Page plein écran (ex. le détail d'un PEA) au lieu d'un tiroir. */
  page?: { back: string };
}

/** Feuille modale qui monte du bas : fond assombri, Échap ou toucher le fond pour fermer. */
export function Sheet({ label, onClose, children, page }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (page) {
    return (
      <div className="page-in fixed inset-0 z-50 overflow-y-auto bg-surface" role="dialog" aria-modal="true" aria-label={label}>
        <div
          className="mx-auto flex max-w-2xl flex-col gap-3 px-4 lg:px-8"
          style={{ paddingTop: 'max(12px, env(safe-area-inset-top))', paddingBottom: 'max(32px, env(safe-area-inset-bottom))' }}
        >
          <button type="button" onClick={onClose} className="press -ml-2 flex min-h-11 items-center gap-0.5 self-start rounded-full px-2 text-[15px] font-bold text-muted">
            <ChevronLeft size={20} aria-hidden="true" /> {page.back}
          </button>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Fermer" onClick={onClose} className="fade-in absolute inset-0 bg-[#0E1A2B]/40" />
      {/* Téléphone : tiroir qui monte du bas. Ordi : fenêtre centrée. */}
      <div
        className="sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[94dvh] max-w-md flex-col gap-2.5 rounded-t-[32px] bg-surface px-5 pt-2.5 lg:top-1/2 lg:bottom-auto lg:-translate-y-1/2 lg:max-h-[86dvh] lg:w-[480px] lg:max-w-[calc(100vw-48px)] lg:rounded-[28px] lg:px-6 lg:pt-5 lg:shadow-float"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="h-[5px] w-10 shrink-0 self-center rounded-full bg-line lg:hidden" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la fenêtre"
          className="press absolute top-3 right-3 z-10 hidden size-9 items-center justify-center rounded-full bg-surface-2 text-muted lg:flex"
        >
          <X size={18} aria-hidden="true" />
        </button>
        {children}
      </div>
    </div>
  );
}
