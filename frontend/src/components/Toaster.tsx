import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useUiStore, type ToastKind } from '../store/ui.store';

const STYLES: Record<ToastKind, { box: string; icon: JSX.Element }> = {
  success: {
    box: 'bg-emerald-600 text-white',
    icon: <CheckCircle2 className="h-5 w-5 shrink-0" />,
  },
  error: {
    box: 'bg-red-600 text-white',
    icon: <AlertCircle className="h-5 w-5 shrink-0" />,
  },
  info: {
    box: 'bg-ink-900 text-white',
    icon: <Info className="h-5 w-5 shrink-0" />,
  },
};

export function Toaster() {
  const { toasts, dismiss } = useUiStore();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:top-5">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={[
            'pointer-events-auto flex w-full max-w-md animate-fade-up items-start gap-2.5 rounded-2xl px-4 py-3 shadow-lift',
            STYLES[toast.kind].box,
          ].join(' ')}
        >
          {STYLES[toast.kind].icon}
          <p className="flex-1 text-sm font-medium">{toast.message}</p>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            className="-mr-1 -mt-0.5 rounded-lg p-1 opacity-70 transition hover:bg-white/15 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
