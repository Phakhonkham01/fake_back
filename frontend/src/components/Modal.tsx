import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

/**
 * Bottom sheet on mobile, centred dialog on desktop - the pattern mobile
 * banking apps use for confirmations.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  dismissable = true,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  dismissable?: boolean;
}) {
  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissable) onClose();
    };

    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose, dismissable]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal>
      <div
        className="absolute inset-0 bg-ink-900/45 backdrop-blur-sm"
        onClick={dismissable ? onClose : undefined}
        aria-hidden
      />
      <div className="relative z-10 w-full max-w-lg animate-pop-in rounded-t-3xl bg-white shadow-card sm:rounded-3xl">
        {title ? (
          <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-5 py-4">
            <h2 className="text-lg font-bold tracking-tight text-ink-900">{title}</h2>
            {dismissable ? (
              <button
                type="button"
                onClick={onClose}
                className="-mr-1.5 -mt-1 rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="max-h-[70vh] overflow-y-auto px-5 py-5">{children}</div>
        {footer ? <div className="border-t border-ink-100 px-5 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}
