import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../store/auth.store';
import { Spinner } from '../components/Feedback';
import { Button } from '../components/Button';
import { useI18n } from '../i18n';
import type { UserRole } from '../types';

export function BootSplash() {
  return (
    <div className="grid min-h-screen place-items-center bg-brand-soft">
      <div className="flex flex-col items-center gap-3">
        <Spinner className="h-7 w-7" />
        <p className="text-sm text-ink-500">LaoBank Simulator</p>
      </div>
    </div>
  );
}

/** Gate for authenticated routes, with an optional role requirement. */
export function ProtectedRoute({ roles }: { roles?: UserRole[] }) {
  const { t } = useI18n();
  const status = useAuthStore((s) => s.status);
  const role = useAuthStore((s) => s.profile?.role ?? null);
  const location = useLocation();

  if (status === 'booting') return <BootSplash />;

  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (roles && role && !roles.includes(role)) {
    return (
      <div className="mx-auto max-w-md py-10 text-center">
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <ShieldAlert className="h-7 w-7" />
        </span>
        <h1 className="text-xl font-bold text-ink-900">{t('error.forbidden')}</h1>
        <p className="mt-2 text-sm text-ink-500">
          {t('settings.role')}: {role}
        </p>
        <Button className="mt-5" onClick={() => window.history.back()}>
          {t('common.back')}
        </Button>
      </div>
    );
  }

  return <Outlet />;
}

/** Keeps signed-in users out of /login and /register. */
export function PublicOnlyRoute() {
  const status = useAuthStore((s) => s.status);
  if (status === 'booting') return <BootSplash />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
