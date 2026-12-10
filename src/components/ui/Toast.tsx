export interface ToastState {
  text: string;
  onUndo?: () => void;
}

export function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  return (
    <div
      role="status"
      className="rise fixed inset-x-0 z-40 mx-auto flex w-fit max-w-[calc(100%-32px)] items-center gap-3 rounded-full bg-selected py-2 pr-2 pl-4 text-[13px] font-semibold text-selected-ink shadow-float ring-1 ring-white/20 lg:!bottom-8 lg:left-[248px]"
      style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 84px)' }}
    >
      <span className="py-1.5">{toast.text}</span>
      {toast.onUndo && (
        <button
          type="button"
          onClick={() => {
            toast.onUndo?.();
            onClose();
          }}
          className="press min-h-9 rounded-full bg-accent px-3 font-bold text-accent-ink"
        >
          Annuler
        </button>
      )}
    </div>
  );
}
