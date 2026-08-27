import { FlaskConical } from 'lucide-react';
import { useT } from '../i18n';

/** Persistent reminder that nothing here touches a real bank. */
export function MockBanner({ className = '' }: { className?: string }) {
  const t = useT();
  return (
    <div
      className={[
        'flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800',
        className,
      ].join(' ')}
    >
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{t('app.mockNotice')}</p>
    </div>
  );
}
