import { Outlet, Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { MockBanner } from '../components/MockBanner';
import { Toaster } from '../components/Toaster';
import { useI18n } from '../i18n';

/** Split layout: brand panel on desktop, form-only on mobile. */
export function AuthLayout() {
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-brand-soft lg:grid lg:grid-cols-2">
      <Toaster />

      <div className="relative hidden overflow-hidden bg-brand-gradient p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-white/10" />

        <Link to="/" className="relative">
          <Logo light size={40} />
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">{t('landing.heroTitle')}</h2>
          <p className="mt-4 text-white/80">{t('landing.heroBody')}</p>
        </div>

        <p className="relative text-sm text-white/70">{t('app.mockNotice')}</p>
      </div>

      <div className="flex min-h-screen flex-col px-5 py-6 lg:min-h-0 lg:justify-center lg:px-12">
        <div className="mb-6 flex items-center justify-between lg:hidden">
          <Link to="/">
            <Logo size={32} />
          </Link>
          <LanguageSwitcher compact />
        </div>

        <div className="mx-auto w-full max-w-md">
          <MockBanner className="mb-5 lg:hidden" />
          <Outlet />
          <div className="mt-6 hidden justify-center lg:flex">
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </div>
  );
}
