import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban } from 'lucide-react';
import { Card, PageHeader } from '../../components/Card';
import { Button } from '../../components/Button';
import { StatusBadge } from '../../components/StatusBadge';
import { QrDisplay } from '../../components/QrDisplay';
import { ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { merchantApi } from '../../services/merchant.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useRealtime } from '../../hooks/useRealtime';
import { usePolling } from '../../hooks/usePolling';
import { useCountdown } from '../../hooks/useCountdown';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { toast } from '../../store/ui.store';
import { formatAmount, formatCountdown, formatDateTime } from '../../utils/format';

export function PaymentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const detail = useAsyncData(() => merchantApi.payment(id!), [id]);
  useRealtime(['payment_requests'], () => void detail.reload());

  const [busy, setBusy] = useState(false);

  const payment = detail.data?.payment;
  const remaining = useCountdown(payment?.expires_at);

  usePolling(() => void detail.reload(), 5000, payment?.status === 'PENDING');

  const cancel = async () => {
    if (!payment) return;
    setBusy(true);
    try {
      await merchantApi.cancelPayment(payment.id);
      toast.success(t('merchant.cancelled'));
      await detail.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (detail.loading && !detail.data) return <LoadingBlock rows={4} />;
  if (detail.error) return <ErrorBlock message={detail.error} onRetry={() => void detail.reload()} />;
  if (!payment) return null;

  const rows = [
    { label: t('common.status'), value: <StatusBadge status={payment.status} /> },
    {
      label: t('common.reference'),
      value: <span className="font-mono text-sm">{payment.payment_reference}</span>,
    },
    { label: t('merchant.orderId'), value: payment.order_id ?? '-' },
    { label: t('common.description'), value: payment.description ?? '-' },
    {
      label: t('nav.transactions'),
      value: <span className="font-mono text-sm">{payment.transaction_reference ?? '-'}</span>,
    },
    { label: t('txn.createdAt'), value: formatDateTime(payment.created_at, locale) },
    { label: t('scan.expiresAt'), value: formatDateTime(payment.expires_at, locale) },
    { label: t('merchant.paidAt'), value: formatDateTime(payment.paid_at, locale) },
  ];

  return (
    <div className="mx-auto max-w-lg">
      <Link
        to="/merchant/payments"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('merchant.paymentsTitle')}
      </Link>

      <PageHeader title={t('merchant.paymentDetail')} />

      {payment.status === 'PENDING' ? (
        <Card className="mb-4">
          <QrDisplay
            payload={payment.qr_payload}
            filename={`payment-${payment.payment_reference}`}
            caption={
              <div>
                <p className="text-3xl font-bold tabular text-ink-900">
                  {formatAmount(payment.amount)}
                  <span className="ml-1.5 text-base font-semibold text-ink-400">LAK</span>
                </p>
                <p className="mt-2 text-sm font-semibold text-brand-700">
                  {remaining > 0
                    ? `${t('merchant.awaitingPayment')} · ${formatCountdown(remaining)}`
                    : t('status.EXPIRED')}
                </p>
              </div>
            }
          />
        </Card>
      ) : (
        <Card className="mb-4 text-center">
          <p className="text-sm text-ink-500">{t('common.amount')}</p>
          <p className="mt-1 text-3xl font-bold tabular text-ink-900">
            {formatAmount(payment.amount)}
            <span className="ml-1.5 text-base font-semibold text-ink-400">LAK</span>
          </p>
        </Card>
      )}

      <Card padded={false}>
        <dl className="divide-y divide-ink-100 px-5">
          {rows.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4 py-3">
              <dt className="text-sm text-ink-500">{row.label}</dt>
              <dd className="max-w-[60%] break-words text-right text-sm font-semibold text-ink-900">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      {payment.status === 'PENDING' ? (
        <Button
          className="mt-4"
          variant="danger"
          fullWidth
          loading={busy}
          icon={<Ban className="h-4 w-4" />}
          onClick={() => void cancel()}
        >
          {t('merchant.cancelPayment')}
        </Button>
      ) : null}
    </div>
  );
}
