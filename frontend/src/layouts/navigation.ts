import {
  Bell,
  Building2,
  CreditCard,
  Home,
  LayoutDashboard,
  ListOrdered,
  QrCode,
  Receipt,
  Repeat,
  ScanLine,
  Settings,
  ShieldCheck,
  Store,
  Users,
  Webhook,
  type LucideIcon,
} from 'lucide-react';
import type { TranslationKey } from '../i18n';
import type { UserRole } from '../types';

export interface NavItem {
  to: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  end?: boolean;
}

export interface NavGroup {
  titleKey: TranslationKey | null;
  items: NavItem[];
  roles?: UserRole[];
}

export const BANKING_ITEMS: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.home', icon: Home, end: true },
  { to: '/transfer', labelKey: 'nav.transfer', icon: Repeat },
  { to: '/scan', labelKey: 'nav.scan', icon: ScanLine },
  { to: '/qr/generate', labelKey: 'nav.receive', icon: QrCode },
  { to: '/transactions', labelKey: 'nav.history', icon: ListOrdered },
  { to: '/accounts', labelKey: 'nav.accounts', icon: CreditCard },
  { to: '/notifications', labelKey: 'nav.notifications', icon: Bell },
];

export const MERCHANT_ITEMS: NavItem[] = [
  { to: '/merchant/dashboard', labelKey: 'nav.merchantDashboard', icon: Store, end: true },
  { to: '/merchant/payment/create', labelKey: 'nav.createPayment', icon: Receipt },
  { to: '/merchant/payments', labelKey: 'nav.payments', icon: ListOrdered },
  { to: '/merchant/webhooks', labelKey: 'nav.webhooks', icon: Webhook },
  { to: '/merchant/settings', labelKey: 'nav.settings', icon: Settings },
];

export const ADMIN_ITEMS: NavItem[] = [
  { to: '/admin/dashboard', labelKey: 'nav.adminDashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/users', labelKey: 'nav.users', icon: Users },
  { to: '/admin/accounts', labelKey: 'nav.accounts', icon: CreditCard },
  { to: '/admin/transactions', labelKey: 'nav.transactions', icon: ListOrdered },
  { to: '/admin/merchants', labelKey: 'nav.merchants', icon: Building2 },
  { to: '/admin/payments', labelKey: 'nav.payments', icon: Receipt },
  { to: '/admin/webhooks', labelKey: 'nav.webhooks', icon: Webhook },
  { to: '/admin/audit-logs', labelKey: 'nav.auditLogs', icon: ShieldCheck },
];

/** Sidebar groups, filtered by the caller's role. */
export function sidebarGroups(role: UserRole): NavGroup[] {
  const groups: NavGroup[] = [{ titleKey: null, items: BANKING_ITEMS }];

  if (role === 'MERCHANT' || role === 'ADMIN') {
    groups.push({ titleKey: 'nav.merchantDashboard', items: MERCHANT_ITEMS });
  }
  if (role === 'ADMIN') {
    groups.push({ titleKey: 'nav.adminDashboard', items: ADMIN_ITEMS });
  }

  groups.push({
    titleKey: 'nav.settings',
    items: [{ to: '/settings', labelKey: 'nav.settings', icon: Settings, end: true }],
  });

  return groups;
}

/**
 * Bottom bar keeps to five targets. The fifth slot goes to whichever console
 * the user actually has, so merchants and admins reach it in one tap.
 */
export function bottomNavItems(role: UserRole): NavItem[] {
  const base = [
    BANKING_ITEMS[0]!,
    BANKING_ITEMS[1]!,
    BANKING_ITEMS[2]!,
    BANKING_ITEMS[4]!,
  ];

  if (role === 'ADMIN') return [...base, ADMIN_ITEMS[0]!];
  if (role === 'MERCHANT') return [...base, MERCHANT_ITEMS[0]!];
  return [...base, BANKING_ITEMS[5]!];
}
