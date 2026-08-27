import { Link } from 'react-router-dom';
import { ArrowRight, PlusCircle, QrCode, Repeat, ScanLine } from 'lucide-react';
import { TotalBalanceCard, AccountCard } from '../../components/BalanceCard';
import { SectionHeader } from '../../components/Card';
import { TransactionRow } from '../../components/TransactionRow';
import { ErrorBlock, LoadingBlock, EmptyState } from '../../components/Feedback';
import { MockBanner } from '../../components/MockBanner';
import { accountsApi, transfersApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useRealtime } from '../../hooks/useRealtime';
import { useAuthStore } from '../../store/auth.store';
import { useI18n } from '../../i18n';

const QUICK_ACTIONS = [
  { to: '/transfer', labelKey: 'nav.transfer', icon: Repeat },
  { to: '/scan', labelKey: 'nav.scan', icon: ScanLine },
  { to: '/qr/generate', labelKey: 'nav.receive', icon: QrCode },
  { to: '/accounts', labelKey: 'accounts.open', icon: PlusCircle },
] as const;

export function DashboardPage() {
  const { t } = useI18n();
  const profile = useAuthStore((s) => s.profile);

  const accounts = useAsyncData(() => accountsApi.list(), []);
  const recent = useAsyncData(() => transfersApi.transactions({ page: 1, pageSize: 5 }), []);

  // Live refresh when money moves or a notification lands.
  useRealtime(['bank_accounts', 'transactions'], () => {
    void accounts.reload();
    void recent.reload();
  });

  const firstName = profile?.full_name?.split(' ')[0] ?? '';

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-ink-500">
          {t('dashboard.greeting')}, <span className="font-semibold text-ink-700">{firstName}</span>
        </p>
      </div>

      {accounts.loading && !accounts.data ? (
        <div className="skeleton h-44 w-full rounded-3xl" />
      ) : accounts.error ? (
        <ErrorBlock message={accounts.error} onRetry={() => void accounts.reload()} />
      ) : accounts.data ? (
        <TotalBalanceCard
          totalBalance={accounts.data.totalBalance}
          accountCount={accounts.data.accounts.length}
        >
          <div className="grid grid-cols-4 gap-2">
            {QUICK_ACTIONS.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 px-1 py-3 text-[11px] font-semibold text-white transition hover:bg-white/25"
              >
                <action.icon className="h-5 w-5" />
                <span className="text-center leading-tight">{t(action.labelKey)}</span>
              </Link>
            ))}
          </div>
        </TotalBalanceCard>
      ) : null}

      <MockBanner />

      <section>
        <SectionHeader
          title={t('dashboard.myAccounts')}
          action={
            <Link
              to="/accounts"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              {t('dashboard.viewAll')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />

        {accounts.loading && !accounts.data ? (
          <LoadingBlock rows={2} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(accounts.data?.accounts ?? []).map((account) => (
              <AccountCard key={account.id} account={account} />
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionHeader
          title={t('dashboard.recentActivity')}
          action={
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              {t('dashboard.viewAll')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />

        {recent.loading && !recent.data ? (
          <LoadingBlock rows={3} />
        ) : recent.error ? (
          <ErrorBlock message={recent.error} onRetry={() => void recent.reload()} />
        ) : (recent.data?.items.length ?? 0) === 0 ? (
          <EmptyState title={t('dashboard.noTransactions')} />
        ) : (
          <div className="card overflow-hidden p-0">
            {recent.data!.items.map((txn) => (
              <TransactionRow key={txn.id} txn={txn} to={`/transactions/${txn.id}`} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
