import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { ConsoleTabs } from '../../layouts/ConsoleTabs';
import { MERCHANT_ITEMS } from '../../layouts/navigation';
import { Button } from '../../components/Button';
import { TextInput, SelectInput } from '../../components/Field';
import { AmountInput } from '../../components/AmountInput';
import { QrDisplay } from '../../components/QrDisplay';
import { ErrorBlock } from '../../components/Feedback';
import { StatusBadge } from '../../components/StatusBadge';
import { merchantApi } from '../../services/merchant.service';
import { useCountdown } from '../../hooks/useCountdown';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useRealtime } from '../../hooks/useRealtime';
import { usePolling } from '../../hooks/usePolling';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { formatAmount, formatCountdown } from '../../utils/format';
import type { PaymentRequest } from '../../types';

const TTL_OPTIONS = [
  { value: '300', label: '5 min' },
  { value: '900', label: '15 min' },
  { value: '1800', label: '30 min' },
  { value: '3600', label: '1 h' },
];

/** Live QR panel: polls/subscribes until the customer pays or it expires. */
function PaymentQrPanel({ payment, onReset }: { payment: PaymentRequest; onReset: () => void }) {
  const { t } = useI18n();

  const live = useAsyncData(() => merchantApi.payment(payment.id), [payment.id]);
  useRealtime(['payment_requests'], () => void live.reload());

  const current = live.data?.payment ?? payment;
  // Poll as well: the QR screen must show "paid" even without Realtime set up.
  usePolling(() => void live.reload(), 4000, current.status === 'PENDING');
  const remaining = useCountdown(current.expires_at);
  const paid = current.status === 'SUCCESS';

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-sm font-semibold text-ink-900">{current.payment_reference}</p>
          {current.order_id ? (
            <p className="text-sm text-ink-500">
              {t('merchant.orderId')}: {current.order_id}
            </p>
          ) : null}
        </div>
        <StatusBadge status={current.status} />
      </div>

      <QrDisplay
        payload={current.qr_payload}
        filename={`payment-${current.payment_reference}`}
        caption={
          <div>
            <p className="text-3xl font-bold tabular text-ink-900">
              {formatAmount(current.amount)}
              <span className="ml-1.5 text-base font-semibold text-ink-400">LAK</span>
            </p>
            {current.description ? <p className="mt-1 text-sm text-ink-500">{current.description}</p> : null}
          </div>
        }
      />

      <div
        className={[
          'rounded-xl px-4 py-3 text-center text-sm font-semibold',
          paid
            ? 'bg-emerald-50 text-emerald-700'
            : remaining > 0
              ? 'bg-brand-50 text-brand-700'
              : 'bg-ink-100 text-ink-500',
        ].join(' ')}
      >
        {paid
          ? `${t('merchant.paidAt')} · ${current.transaction_reference ?? ''}`
          : remaining > 0
            ? `${t('merchant.awaitingPayment')} · ${formatCountdown(remaining)}`
            : t('status.EXPIRED')}
      </div>

      <div className="flex gap-2">
        <Button variant="secondary" fullWidth onClick={onReset}>
          {t('merchant.createPayment')}
        </Button>
        <Link to={`/merchant/payments/${current.id}`} className="w-full">
          <Button fullWidth>{t('merchant.paymentDetail')}</Button>
        </Link>
      </div>
    </Card>
  );
}

export function PaymentCreatePage() {
  const { t } = useI18n();

  const [amount, setAmount] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [orderId, setOrderId] = useState('');
  const [ttl, setTtl] = useState('900');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PaymentRequest | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { payment } = await merchantApi.createPayment({
        amount: amount!,
        description: description.trim() || null,
        orderId: orderId.trim() || null,
        expiresInSeconds: Number(ttl),
      });
      setCreated(payment);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setCreated(null);
    setAmount(null);
    setDescription('');
    setOrderId('');
    setError(null);
  };

  return (
    <div className="mx-auto max-w-xl">
      <ConsoleTabs items={MERCHANT_ITEMS} />
      <PageHeader
        title={t('merchant.createPaymentTitle')}
        subtitle={t('merchant.createPaymentSubtitle')}
      />

      {created ? (
        <PaymentQrPanel payment={created} onReset={reset} />
      ) : (
        <Card className="space-y-5">
          <AmountInput
            label={t('common.amount')}
            value={amount}
            onChange={setAmount}
            quickAmounts={[15_000, 25_000, 45_000, 100_000]}
            autoFocus
          />

          <TextInput
            label={`${t('common.description')} (${t('common.optional')})`}
            placeholder="2x Lao coffee"
            value={description}
            maxLength={200}
            onChange={(event) => setDescription(event.target.value)}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label={`${t('merchant.orderId')} (${t('common.optional')})`}
              placeholder="ORDER-001"
              value={orderId}
              maxLength={64}
              onChange={(event) => setOrderId(event.target.value)}
              hint={t('merchant.orderIdHint')}
              className="font-mono text-sm"
            />
            <SelectInput
              label={t('merchant.expiresIn')}
              value={ttl}
              onChange={(event) => setTtl(event.target.value)}
            >
              {TTL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectInput>
          </div>

          {error ? <ErrorBlock message={error} /> : null}

          <Button
            size="lg"
            fullWidth
            loading={busy}
            disabled={!amount || amount <= 0}
            icon={<Receipt className="h-5 w-5" />}
            onClick={() => void submit()}
          >
            {t('merchant.createPayment')}
          </Button>
        </Card>
      )}
    </div>
  );
}
