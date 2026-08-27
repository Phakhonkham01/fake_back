import { Building2, CreditCard, ListOrdered, TrendingUp, Users, Wallet, Webhook } from 'lucide-react';
import { PageHeader, StatCard, SectionHeader, Card } from '../../components/Card';
import { ConsoleTabs } from '../../layouts/ConsoleTabs';
import { ADMIN_ITEMS } from '../../layouts/navigation';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { adminApi } from '../../services/admin.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useI18n } from '../../i18n';
import { formatAmount, formatDateTime } from '../../utils/format';

export function AdminDashboardPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const data = useAsyncData(() => adminApi.dashboard(), []);

  if (data.loading && !data.data) {
    return (
      <div>
        <ConsoleTabs items={ADMIN_ITEMS} />
        <LoadingBlock rows={5} />
      </div>
    );
  }

  if (data.error) {
    return (
      <div>
        <ConsoleTabs items={ADMIN_ITEMS} />
        <ErrorBlock message={data.error} onRetry={() => void data.reload()} />
      </div>
    );
  }

  const { stats, recentTransactions, recentAudit } = data.data!;

  return (
    <div>
      <ConsoleTabs items={ADMIN_ITEMS} />
      <PageHeader title={t('admin.dashboard')} subtitle={t('app.mockNotice')} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t('admin.statUsers')} value={stats.users} icon={<Users className="h-5 w-5" />} />
        <StatCard label={t('admin.statAccounts')} value={stats.accounts} icon={<CreditCard className="h-5 w-5" />} />
        <StatCard label={t('admin.statMerchants')} value={stats.merchants} icon={<Building2 className="h-5 w-5" />} />
        <StatCard
          label={t('admin.statTransactions')}
          value={stats.transactions}
          hint={`${stats.transactions_today} today`}
          icon={<ListOrdered className="h-5 w-5" />}
        />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('admin.statFloat')}
          value={formatAmount(stats.total_balance)}
          hint="LAK"
          tone="brand"
          icon={<Wallet className="h-5 w-5" />}
        />
        <StatCard
          label={t('admin.statVolumeToday')}
          value={formatAmount(stats.volume_today)}
          hint="LAK"
          tone="positive"
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard label={t('admin.statVolumeTotal')} value={formatAmount(stats.volume_total)} hint="LAK" />
        <StatCard
          label={t('admin.statWebhooksFailed')}
          value={stats.webhooks_failed}
          hint={`${stats.webhooks} total`}
          tone={stats.webhooks_failed > 0 ? 'negative' : 'default'}
          icon={<Webhook className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <SectionHeader title={t('admin.recentTransactions')} />
          <Card padded={false}>
            {recentTransactions.length === 0 ? (
              <p className="p-5 text-sm text-ink-500">{t('common.noResults')}</p>
            ) : (
              recentTransactions.map((txn) => (
                <div
                  key={txn.id}
                  className="flex items-center justify-between gap-3 border-b border-ink-100 px-4 py-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-ink-900">
                      {txn.transaction_reference}
                    </p>
                    <p className="text-xs text-ink-500">
                      {t(`txn.type.${txn.transaction_type}` as 'txn.type.ACCOUNT_TRANSFER')} ·{' '}
                      {formatDateTime(txn.created_at, locale)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold tabular text-ink-900">{formatAmount(txn.amount)}</p>
                    <StatusBadge status={txn.status} size="sm" />
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>

        <div>
          <SectionHeader title={t('admin.recentAudit')} />
          <Card padded={false}>
            {recentAudit.length === 0 ? (
              <p className="p-5 text-sm text-ink-500">{t('common.noResults')}</p>
            ) : (
              recentAudit.map((entry) => (
                <div key={entry.id} className="border-b border-ink-100 px-4 py-3 last:border-0">
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full bg-ink-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-700">
                      {entry.action}
                    </span>
                    <span className="shrink-0 text-xs text-ink-400">
                      {formatDateTime(entry.created_at, locale)}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate text-sm text-ink-600">
                    {entry.profiles?.full_name ?? 'system'}
                    {entry.entity_type ? ` · ${entry.entity_type}` : ''}
                    {entry.ip_address ? ` · ${entry.ip_address}` : ''}
                  </p>
                </div>
              ))
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
