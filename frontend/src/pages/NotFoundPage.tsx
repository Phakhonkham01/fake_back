import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '../components/Button';
import { useI18n } from '../i18n';
import { useAuthStore } from '../store/auth.store';

export function NotFoundPage() {
  const { t } = useI18n();
  const authenticated = useAuthStore((s) => s.status === 'authenticated');

  return (
    <div className="grid min-h-screen place-items-center bg-brand-soft px-5">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-3xl bg-white text-brand-600 shadow-card">
          <Compass className="h-8 w-8" />
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">{t('error.notFound')}</h1>
        <p className="mt-2 text-ink-500">{t('error.notFoundBody')}</p>
        <Link to={authenticated ? '/dashboard' : '/'} className="mt-6 inline-block">
          <Button>{authenticated ? t('error.goHome') : t('app.name')}</Button>
        </Link>
      </div>
    </div>
  );
}
