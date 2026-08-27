import { NavLink } from 'react-router-dom';
import { useI18n } from '../i18n';
import type { NavItem } from './navigation';

/**
 * Horizontal sub-navigation for the merchant and admin consoles - keeps their
 * sections reachable on mobile, where the bottom bar only has one slot for them.
 */
export function ConsoleTabs({ items }: { items: NavItem[] }) {
  const { t } = useI18n();

  return (
    <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              [
                'inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition',
                isActive
                  ? 'bg-brand-600 text-white shadow-lift'
                  : 'bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-brand-50 hover:text-brand-700',
              ].join(' ')
            }
          >
            <Icon className="h-4 w-4" />
            {t(item.labelKey)}
          </NavLink>
        );
      })}
    </div>
  );
}
