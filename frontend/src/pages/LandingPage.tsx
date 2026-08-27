import { Link } from 'react-router-dom';
import { ArrowRight, QrCode, Repeat, Webhook } from 'lucide-react';
import { Logo } from '../components/Logo';
import { Button } from '../components/Button';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { MockBanner } from '../components/MockBanner';
import { useI18n } from '../i18n';
import { useAuthStore } from '../store/auth.store';

export function LandingPage() {
  const { t } = useI18n();
  const authenticated = useAuthStore((s) => s.status === 'authenticated');

  const features = [
    { icon: Repeat, title: t('landing.feature1Title'), body: t('landing.feature1Body') },
    { icon: QrCode, title: t('landing.feature2Title'), body: t('landing.feature2Body') },
    { icon: Webhook, title: t('landing.feature3Title'), body: t('landing.feature3Body') },
  ];

  return (
    <div className="min-h-screen bg-brand-soft">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          {authenticated ? (
            <Link to="/dashboard">
              <Button size="sm">{t('nav.home')}</Button>
            </Link>
          ) : (
            <Link to="/login">
              <Button size="sm" variant="secondary">
                {t('landing.ctaLogin')}
              </Button>
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16">
        <section className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:py-16">
          <div>
            <span className="inline-flex items-center rounded-full bg-brand-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand-700">
              {t('app.tagline')}
            </span>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight text-ink-900 sm:text-5xl">
              {t('landing.heroTitle')}
            </h1>
            <p className="mt-4 max-w-xl text-lg text-ink-600">{t('landing.heroBody')}</p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link to={authenticated ? '/dashboard' : '/register'}>
                <Button size="lg" icon={<ArrowRight className="h-5 w-5" />}>
                  {authenticated ? t('nav.home') : t('landing.ctaRegister')}
                </Button>
              </Link>
              {!authenticated ? (
                <Link to="/login">
                  <Button size="lg" variant="secondary">
                    {t('landing.ctaLogin')}
                  </Button>
                </Link>
              ) : null}
            </div>

            <MockBanner className="mt-7 max-w-xl" />
          </div>

          <div className="relative mx-auto w-full max-w-sm">
            <div className="rounded-[2rem] border-8 border-ink-900 bg-white p-3 shadow-lift">
              <div className="rounded-[1.4rem] bg-brand-gradient p-5 text-white">
                <p className="text-xs text-white/70">{t('dashboard.totalBalance')}</p>
                <p className="mt-1.5 text-3xl font-bold tabular">
                  5,000,000 <span className="text-sm font-semibold text-white/70">LAK</span>
                </p>
                <p className="mt-1 text-xs text-white/60">LAO-100000001</p>
              </div>

              <div className="mt-3 space-y-2">
                {[
                  { name: 'Demo Coffee Shop', amount: '- 45,000', tone: 'text-ink-900' },
                  { name: 'Test User Two', amount: '+ 250,000', tone: 'text-emerald-600' },
                  { name: 'QR transfer', amount: '- 80,000', tone: 'text-ink-900' },
                ].map((row) => (
                  <div key={row.name} className="flex items-center justify-between rounded-xl bg-ink-50 px-3.5 py-2.5">
                    <span className="text-sm font-medium text-ink-700">{row.name}</span>
                    <span className={`text-sm font-bold tabular ${row.tone}`}>{row.amount}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title} className="card p-5">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 font-bold text-ink-900">{feature.title}</h3>
              <p className="mt-1.5 text-sm text-ink-500">{feature.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-ink-200 bg-white py-6">
        <p className="mx-auto max-w-6xl px-5 text-center text-sm text-ink-500">
          {t('app.name')} · {t('app.mockNotice')}
        </p>
      </footer>
    </div>
  );
}
