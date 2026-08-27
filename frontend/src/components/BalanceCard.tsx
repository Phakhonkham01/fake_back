import { Eye, EyeOff, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { formatAmount } from '../utils/format';
import { copyToClipboard } from '../utils/qrcode';
import { useUiStore } from '../store/ui.store';
import { useT } from '../i18n';
import type { BankAccount } from '../types';
import { StatusBadge } from './StatusBadge';

/** The hero balance card at the top of the dashboard. */
export function TotalBalanceCard({
  totalBalance,
  accountCount,
  children,
}: {
  totalBalance: number;
  accountCount: number;
  children?: React.ReactNode;
}) {
  const t = useT();
  const { balanceHidden, toggleBalanceHidden } = useUiStore();

  return (
    <div className="relative overflow-hidden rounded-3xl bg-brand-gradient p-6 text-white shadow-lift">
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-white/10" />

      <div className="relative">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-white/75">{t('dashboard.totalBalance')}</p>
            <p className="mt-2 text-[34px] font-bold leading-none tabular tracking-tight">
              {balanceHidden ? '••••••••' : formatAmount(totalBalance)}
              <span className="ml-2 text-base font-semibold text-white/70">LAK</span>
            </p>
            <p className="mt-2 text-sm text-white/70">
              {t('dashboard.acrossAccounts', { count: accountCount })}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleBalanceHidden}
            className="rounded-xl bg-white/15 p-2.5 text-white transition hover:bg-white/25"
            aria-label={balanceHidden ? t('dashboard.showBalance') : t('dashboard.hideBalance')}
          >
            {balanceHidden ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
          </button>
        </div>
        {children ? <div className="mt-6">{children}</div> : null}
      </div>
    </div>
  );
}

/** One account in the accounts list, with a copyable account number. */
export function AccountCard({
  account,
  selected = false,
  onClick,
}: {
  account: BankAccount;
  selected?: boolean;
  onClick?: () => void;
}) {
  const t = useT();
  const balanceHidden = useUiStore((s) => s.balanceHidden);
  const [copied, setCopied] = useState(false);

  const copy = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (await copyToClipboard(account.account_number)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) onClick();
      }}
      className={[
        'card p-4 transition',
        onClick ? 'cursor-pointer hover:shadow-lift' : '',
        selected ? 'ring-2 ring-brand-500' : '',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold text-ink-900">{account.account_name}</p>
            {account.is_primary ? (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                {t('dashboard.primary')}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={copy}
            className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm text-ink-500 transition hover:text-brand-600"
          >
            {account.account_number}
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>
        <StatusBadge status={account.status} size="sm" />
      </div>

      <p className="mt-3 text-xl font-bold tabular text-ink-900">
        {balanceHidden ? '••••••' : formatAmount(account.balance)}
        <span className="ml-1.5 text-sm font-semibold text-ink-400">LAK</span>
      </p>
    </div>
  );
}
