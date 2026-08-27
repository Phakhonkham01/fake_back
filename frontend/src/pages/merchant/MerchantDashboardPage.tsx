import { Link } from 'react-router-dom';
import { ArrowRight, CircleDollarSign, Clock, Receipt, TimerOff } from 'lucide-react';
import { PageHeader, StatCard, SectionHeader, Card } from '../../components/Card';
import { ConsoleTabs } from '../../layouts/ConsoleTabs';
import { MERCHANT_ITEMS } from '../../layouts/navigation';
import { Button } from '../../components/Button';
import { StatusBadge } from '../../components/StatusBadge';
import { CopyField } from '../../components/CopyField';
import { EmptyState, ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { merchantApi } from '../../services/merchant.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useRealtime } from '../../hooks/useRealtime';
import { useI18n } from '../../i18n';
import { formatAmount, formatDateTime } from '../../utils/format';

export function MerchantDashboardPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const profile = useAsyncData(() => merchantApi.me(), []);
  const payments = useAsyncData(() => merchantApi.payments({ page: 1, pageSize: 5 }), []);

  // A customer paying a QR flips payment_requests - refresh both panels live.
  useRealtime(['payment_requests', 'transactions'], () => {
    void profile.reload();
    void payments.reload();
  });

  if (profile.loading && !profile.data) {
    return (
      <div>
        <ConsoleTabs items={MERCHANT_ITEMS} />
        <LoadingBlock rows={4} />
      </div>
    );
  }

  if (profile.error) {
    return (
      <div>
        <ConsoleTabs items={MERCHANT_ITEMS} />
        <ErrorBlock message={profile.error} onRetry={() => void profile.reload()} />
      </div>
    );
  }

  const merchant = profile.data!.merchant;
  const stats = profile.data!.stats;

  return (
    <div>
      <ConsoleTabs items={MERCHANT_ITEMS} />

      <PageHeader
        title={merchant.merchant_name}
        subtitle={`${t('merchant.code')}: ${merchant.merchant_code}`}
        action={
          <Link to="/merchant/payment/create">
            <Button icon={<Receipt className="h-4 w-4" />}>{t('merchant.createPayment')}</Button>
          </Link>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('merchant.statCollected')}
          value={`${formatAmount(stats.total_collected)}`}
          hint="LAK"
          tone="positive"
          icon={<CircleDollarSign className="h-5 w-5" />}
        />
        <StatCard label={t('merchant.statTotal')} value={stats.total_requests} icon={<Receipt className="h-5 w-5" />} />
        <StatCard
          label={t('merchant.statPending')}
          value={stats.pending}
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          label={t('merchant.statExpired')}
          value={stats.expired}
          icon={<TimerOff className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionHeader
            title={t('merchant.paymentsTitle')}
            action={
              <Link
                to="/merchant/payments"
                className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                {t('dashboard.viewAll')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />

          {payments.loading && !payments.data ? (
            <LoadingBlock rows={3} />
          ) : (payments.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              title={t('merchant.noPayments')}
              action={
                <Link to="/merchant/payment/create">
                  <Button size="sm">{t('merchant.createPayment')}</Button>
                </Link>
              }
            />
          ) : (
            <div className="card overflow-hidden p-0">
              {payments.data!.items.map((payment) => (
                <Link
                  key={payment.id}
                  to={`/merchant/payments/${payment.id}`}
                  className="flex items-center gap-3 border-b border-ink-100 px-4 py-3.5 transition last:border-0 hover:bg-brand-50/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm font-semibold text-ink-900">
                      {payment.payment_reference}
                    </p>
                    <p className="truncate text-[13px] text-ink-500">
                      {payment.order_id ? `${t('merchant.orderId')}: ${payment.order_id} · ` : ''}
                      {formatDateTime(payment.created_at, locale)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold tabular text-ink-900">{formatAmount(payment.amount)}</p>
                    <div className="mt-1">
                      <StatusBadge status={payment.status} size="sm" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div>
          <SectionHeader title={t('merchant.settingsTitle')} />
          <Card className="space-y-4">
            <CopyField label={t('merchant.code')} value={merchant.merchant_code} />
            <CopyField label={t('merchant.callbackUrl')} value={merchant.callback_url} mono />
            <CopyField
              label={t('merchant.settlementAccount')}
              value={merchant.settlement_account_number ?? null}
            />
            <Link to="/merchant/settings" className="block">
              <Button variant="secondary" fullWidth>
                {t('merchant.settingsTitle')}
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
