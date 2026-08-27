import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, X } from 'lucide-react';
import { Logo } from '../components/Logo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { Toaster } from '../components/Toaster';
import { useAuthStore } from '../store/auth.store';
import { useI18n } from '../i18n';
import { initials } from '../utils/format';
import { notificationsApi } from '../services/banking.service';
import { useAsyncData } from '../hooks/useAsyncData';
import { useRealtime } from '../hooks/useRealtime';
import { bottomNavItems, sidebarGroups, type NavItem, type NavGroup } from './navigation';

function NavRow({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const { t } = useI18n();
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        [
          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition',
          isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
        ].join(' ')
      }
    >
      <Icon className="h-5 w-5 shrink-0" />
      {t(item.labelKey)}
    </NavLink>
  );
}

function NavGroups({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const { t } = useI18n();

  return (
    <>
      {groups.map((group, index) => (
        <div key={group.titleKey ?? `group-${index}`} className="mb-5">
          {group.titleKey ? (
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-ink-400">
              {t(group.titleKey)}
            </p>
          ) : null}
          <div className="space-y-0.5">
            {group.items.map((item) => (
              <NavRow key={item.to} item={item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export function AppShell() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const profile = useAuthStore((s) => s.profile);
  const logout = useAuthStore((s) => s.logout);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const role = profile?.role ?? 'USER';
  const groups = sidebarGroups(role);
  const bottom = bottomNavItems(role);

  // Header bell badge. Realtime keeps it live; it also refetches on navigation.
  const unread = useAsyncData(() => notificationsApi.list({ page: 1, pageSize: 1 }), []);
  useRealtime(['notifications'], () => void unread.reload());
  const unreadCount = unread.data?.unreadCount ?? 0;

  const doLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-ink-100">
      <Toaster />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-ink-200 bg-white lg:flex">
        <div className="px-5 py-5">
          <NavLink to="/dashboard">
            <Logo />
          </NavLink>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          <NavGroups groups={groups} />
        </nav>

        <div className="border-t border-ink-200 p-4">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">
              {initials(profile?.full_name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-900">{profile?.full_name}</p>
              <p className="truncate text-xs text-ink-500">{role}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <LanguageSwitcher compact />
            <Button
              size="sm"
              variant="ghost"
              icon={<LogOut className="h-4 w-4" />}
              onClick={() => setLogoutOpen(true)}
            >
              {t('nav.logout')}
            </Button>
          </div>
        </div>
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-900/45" onClick={() => setDrawerOpen(false)} aria-hidden />
          <div className="relative flex h-full w-[80%] max-w-xs flex-col bg-white shadow-lift">
            <div className="flex items-center justify-between px-4 py-4">
              <Logo size={30} />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100"
                aria-label={t('common.close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 pb-4">
              <NavGroups groups={groups} onNavigate={() => setDrawerOpen(false)} />
            </nav>
            <div className="border-t border-ink-200 p-4">
              <LanguageSwitcher />
              <Button
                variant="ghost"
                size="sm"
                fullWidth
                className="mt-2 justify-start"
                icon={<LogOut className="h-4 w-4" />}
                onClick={() => {
                  setDrawerOpen(false);
                  setLogoutOpen(true);
                }}
              >
                {t('nav.logout')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="lg:pl-72">
        <header className="sticky top-0 z-20 border-b border-ink-200 bg-white/85 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="-ml-1.5 rounded-lg p-2 text-ink-600 hover:bg-ink-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="lg:hidden">
              <Logo size={28} />
            </div>

            <div className="ml-auto flex items-center gap-1">
              <div className="hidden lg:block">
                <LanguageSwitcher compact />
              </div>
              <NavLink
                to="/notifications"
                className="relative rounded-xl p-2 text-ink-600 transition hover:bg-ink-100"
                aria-label={t('nav.notifications')}
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 ? (
                  <span className="absolute right-1 top-1 grid h-4 min-w-[1rem] place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </NavLink>
              <span className="ml-1 grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white lg:hidden">
                {initials(profile?.full_name)}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 pb-28 pt-5 lg:pb-12">
          <Outlet />
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-around px-1 pt-1.5">
          {bottom.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  [
                    'flex flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition',
                    isActive ? 'text-brand-700' : 'text-ink-400',
                  ].join(' ')
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={[
                        'grid h-8 w-full max-w-[52px] place-items-center rounded-xl transition',
                        isActive ? 'bg-brand-50' : '',
                      ].join(' ')}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="truncate">{t(item.labelKey)}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      <Modal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title={t('nav.logout')}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={() => setLogoutOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" fullWidth onClick={() => void doLogout()}>
              {t('nav.logout')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-600">{t('auth.logoutConfirm')}</p>
      </Modal>
    </div>
  );
}
