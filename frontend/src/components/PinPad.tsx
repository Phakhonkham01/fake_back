import { useEffect, useState } from 'react';
import { Delete, ShieldCheck } from 'lucide-react';
import { Button } from './Button';
import { Spinner } from './Feedback';
import { useT } from '../i18n';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

/**
 * 6-digit PIN entry. The PIN is held in local state only and handed straight to
 * the API call that needs it; it is never persisted.
 */
export function PinPad({
  onSubmit,
  loading = false,
  error,
  title,
  subtitle,
  onCancel,
}: {
  onSubmit: (pin: string) => void;
  loading?: boolean;
  error?: string | null;
  title?: string;
  subtitle?: string;
  onCancel?: () => void;
}) {
  const t = useT();
  const [pin, setPin] = useState('');

  // Auto-submit as soon as the sixth digit lands - one less tap.
  useEffect(() => {
    if (pin.length === 6 && !loading) {
      onSubmit(pin);
      setPin('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, loading]);

  useEffect(() => {
    if (error) setPin('');
  }, [error]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (loading) return;
      if (/^\d$/.test(event.key)) setPin((p) => (p.length < 6 ? p + event.key : p));
      else if (event.key === 'Backspace') setPin((p) => p.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loading]);

  return (
    <div className="flex flex-col items-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <ShieldCheck className="h-6 w-6" />
      </span>
      <h3 className="mt-3 text-center text-lg font-bold text-ink-900">{title ?? t('transfer.enterPin')}</h3>
      <p className="mt-1 text-center text-sm text-ink-500">{subtitle ?? t('transfer.pinSubtitle')}</p>

      <div className="my-6 flex items-center gap-3" aria-label="PIN entry">
        {Array.from({ length: 6 }).map((_, index) => (
          <span
            key={index}
            className={[
              'h-3.5 w-3.5 rounded-full transition',
              index < pin.length ? 'scale-110 bg-brand-600' : 'bg-ink-200',
            ].join(' ')}
          />
        ))}
      </div>

      {error ? <p className="mb-4 text-center text-sm font-medium text-red-600">{error}</p> : null}
      {loading ? (
        <div className="mb-4 flex items-center gap-2 text-sm text-ink-500">
          <Spinner className="h-4 w-4" />
          {t('transfer.sending')}
        </div>
      ) : null}

      <div className="grid w-full max-w-xs grid-cols-3 gap-2.5">
        {KEYS.map((key, index) =>
          key === '' ? (
            <span key={`gap-${index}`} />
          ) : (
            <button
              key={key}
              type="button"
              disabled={loading}
              onClick={() =>
                key === 'del'
                  ? setPin((p) => p.slice(0, -1))
                  : setPin((p) => (p.length < 6 ? p + key : p))
              }
              className="grid h-14 place-items-center rounded-2xl bg-ink-100 text-xl font-semibold text-ink-800 transition
                         hover:bg-ink-200 active:scale-95 disabled:opacity-50"
            >
              {key === 'del' ? <Delete className="h-5 w-5" /> : key}
            </button>
          ),
        )}
      </div>

      {onCancel ? (
        <Button variant="ghost" size="sm" className="mt-5" onClick={onCancel} disabled={loading}>
          {t('common.cancel')}
        </Button>
      ) : null}
    </div>
  );
}
