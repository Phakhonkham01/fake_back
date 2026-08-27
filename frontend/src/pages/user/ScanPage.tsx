import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Store, User } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { TextArea } from '../../components/Field';
import { AmountInput } from '../../components/AmountInput';
import { AccountSelect } from '../../components/AccountSelect';
import { QrScanner } from '../../components/QrScanner';
import { PinPad } from '../../components/PinPad';
import { ResultScreen } from '../../components/ResultScreen';
import { ErrorBlock, LoadingBlock, Spinner } from '../../components/Feedback';
import { StatusBadge } from '../../components/StatusBadge';
import { accountsApi, qrApi, transfersApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useI18n } from '../../i18n';
import { toApiError } from '../../utils/errors';
import { newIdempotencyKey } from '../../utils/idempotency';
import { formatAmount, formatDateTime } from '../../utils/format';
import type { QrPayResult, QrValidation } from '../../types';

type Step = 'scan' | 'confirm' | 'pin' | 'result';

export function ScanPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';
  const navigate = useNavigate();

  const accounts = useAsyncData(() => accountsApi.list(), []);
  const accountList = accounts.data?.accounts ?? [];

  const [step, setStep] = useState<Step>('scan');
  const [payload, setPayload] = useState('');
  const [pasted, setPasted] = useState('');
  const [validation, setValidation] = useState<QrValidation | null>(null);
  const [validating, setValidating] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [senderAccountId, setSenderAccountId] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => newIdempotencyKey('qrpay'));

  const [submitting, setSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [result, setResult] = useState<QrPayResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    if (!senderAccountId && accountList.length > 0) {
      setSenderAccountId((accountList.find((a) => a.status === 'ACTIVE') ?? accountList[0]!).id);
    }
  }, [accountList, senderAccountId]);

  const validate = async (raw: string) => {
    setValidating(true);
    setScanError(null);
    try {
      const parsed = await qrApi.validate(raw);
      setPayload(raw);
      setValidation(parsed);
      setAmount(parsed.amount);
      setStep('confirm');
    } catch (error) {
      setScanError(toApiError(error).message);
    } finally {
      setValidating(false);
    }
  };

  const sender = accountList.find((a) => a.id === senderAccountId) ?? null;
  const insufficient = !!sender && amount !== null && amount > sender.balance;

  const canPay =
    !!validation?.payable && !!senderAccountId && amount !== null && amount > 0 && !insufficient;

  const pay = async (pin: string) => {
    setSubmitting(true);
    setPinError(null);
    try {
      const payResult = await transfersApi.byQr({
        senderAccountId,
        qrPayload: payload,
        // A fixed-amount QR must not be overridden, so only send it when editable.
        amount: validation?.amountEditable && amount ? amount : undefined,
        pin,
        idempotencyKey,
      });
      setResult(payResult);
      setFailure(null);
      setStep('result');
      void accounts.reload();
    } catch (error) {
      const api = toApiError(error);
      if (api.code === 'INVALID_PIN' || api.code === 'PIN_RATE_LIMITED') {
        setPinError(api.message);
      } else {
        setFailure(api.message);
        setStep('result');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const restart = () => {
    setStep('scan');
    setPayload('');
    setPasted('');
    setValidation(null);
    setAmount(null);
    setResult(null);
    setFailure(null);
    setPinError(null);
    setScanError(null);
    setIdempotencyKey(newIdempotencyKey('qrpay'));
  };

  if (accounts.loading && !accounts.data) {
    return (
      <div>
        <PageHeader title={t('scan.title')} />
        <LoadingBlock rows={3} />
      </div>
    );
  }

  if (step === 'result') {
    const txn = result?.transaction;

    return txn ? (
      <ResultScreen
        kind="success"
        title={result?.kind === 'MERCHANT_PAYMENT' ? t('scan.paymentSuccessTitle') : t('transfer.successTitle')}
        amount={txn.amount}
        rows={[
          {
            label: result?.kind === 'MERCHANT_PAYMENT' ? t('scan.merchant') : t('txn.receiver'),
            value: result?.payment?.merchant_name ?? txn.receiver.holder_name ?? txn.receiver.account_name,
          },
          ...(result?.payment
            ? [
                {
                  label: t('common.reference'),
                  value: <span className="font-mono">{result.payment.payment_reference}</span>,
                },
                ...(result.payment.order_id
                  ? [{ label: t('scan.orderId'), value: result.payment.order_id }]
                  : []),
              ]
            : [
                {
                  label: t('accounts.number'),
                  value: <span className="font-mono">{txn.receiver.account_number}</span>,
                },
              ]),
          {
            label: t('txn.detailTitle'),
            value: <span className="font-mono">{txn.transaction_reference}</span>,
          },
          { label: t('txn.completedAt'), value: formatDateTime(txn.completed_at, locale) },
        ]}
        note={result?.webhookQueued ? t('scan.webhookQueued') : null}
        actions={
          <>
            <Button fullWidth onClick={() => navigate(`/transactions/${txn.id}`)}>
              {t('transfer.viewReceipt')}
            </Button>
            <Button variant="secondary" fullWidth onClick={restart}>
              {t('scan.scanAnother')}
            </Button>
          </>
        }
      />
    ) : (
      <ResultScreen
        kind="error"
        title={t('transfer.failedTitle')}
        rows={[{ label: t('common.error'), value: failure ?? t('common.error') }]}
        actions={
          <>
            <Button fullWidth onClick={restart}>
              {t('common.retry')}
            </Button>
            <Link to="/dashboard">
              <Button variant="secondary" fullWidth>
                {t('nav.home')}
              </Button>
            </Link>
          </>
        }
      />
    );
  }

  if (step === 'pin') {
    return (
      <div className="mx-auto max-w-md">
        <Card className="mb-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-ink-500">{t('scan.payTo')}</p>
              <p className="truncate font-semibold text-ink-900">
                {validation?.merchant?.merchant_name ?? validation?.receiver?.holder_name}
              </p>
            </div>
            <p className="shrink-0 text-lg font-bold tabular text-ink-900">{formatAmount(amount)} LAK</p>
          </div>
        </Card>

        <Card>
          <PinPad
            onSubmit={(pin) => void pay(pin)}
            loading={submitting}
            error={pinError}
            onCancel={() => {
              setPinError(null);
              setStep('confirm');
            }}
          />
        </Card>
      </div>
    );
  }

  if (step === 'confirm' && validation) {
    const merchant = validation.type === 'MERCHANT_PAYMENT';

    return (
      <div className="mx-auto max-w-xl">
        <PageHeader title={merchant ? t('scan.merchant') : t('scan.payTo')} />

        <Card className="space-y-5">
          <div className="flex items-start gap-3.5 rounded-2xl bg-brand-50 p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-brand-600">
              {merchant ? <Store className="h-5 w-5" /> : <User className="h-5 w-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-ink-900">
                {validation.merchant?.merchant_name ?? validation.receiver?.holder_name}
              </p>
              <p className="truncate font-mono text-sm text-ink-500">
                {validation.merchant?.merchant_code ?? validation.receiver?.account_number}
              </p>
              {validation.payment?.description ? (
                <p className="mt-1 truncate text-sm text-ink-500">{validation.payment.description}</p>
              ) : null}
            </div>
            {validation.payment ? <StatusBadge status={validation.payment.status} size="sm" /> : null}
          </div>

          {!validation.payable ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="text-sm font-semibold">{t('scan.notPayable')}</p>
                <p className="text-sm">{validation.reason}</p>
              </div>
            </div>
          ) : null}

          {validation.payment ? (
            <dl className="divide-y divide-ink-100 rounded-xl border border-ink-100">
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-sm text-ink-500">{t('common.reference')}</dt>
                <dd className="font-mono text-sm font-semibold">{validation.payment.payment_reference}</dd>
              </div>
              {validation.payment.order_id ? (
                <div className="flex justify-between px-3.5 py-2.5">
                  <dt className="text-sm text-ink-500">{t('scan.orderId')}</dt>
                  <dd className="text-sm font-semibold">{validation.payment.order_id}</dd>
                </div>
              ) : null}
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-sm text-ink-500">{t('scan.expiresAt')}</dt>
                <dd className="text-sm font-semibold">{formatDateTime(validation.payment.expires_at, locale)}</dd>
              </div>
            </dl>
          ) : null}

          <AccountSelect
            accounts={accountList}
            value={senderAccountId}
            onChange={setSenderAccountId}
            label={t('transfer.from')}
          />

          {validation.amountEditable ? (
            <AmountInput
              label={t('transfer.amount')}
              value={amount}
              onChange={setAmount}
              quickAmounts={[20_000, 50_000, 100_000, 500_000]}
              error={insufficient ? t('transfer.insufficient') : undefined}
              autoFocus
            />
          ) : (
            <div className="rounded-2xl bg-ink-50 p-4 text-center">
              <p className="text-sm text-ink-500">{t('common.amount')}</p>
              <p className="mt-1 text-3xl font-bold tabular text-ink-900">
                {formatAmount(validation.amount)}
                <span className="ml-1.5 text-base font-semibold text-ink-400">LAK</span>
              </p>
              {insufficient ? (
                <p className="mt-2 text-sm font-medium text-red-600">{t('transfer.insufficient')}</p>
              ) : null}
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={restart}>
              {t('scan.scanAnother')}
            </Button>
            <Button
              fullWidth
              size="lg"
              disabled={!canPay}
              icon={<ArrowRight className="h-5 w-5" />}
              onClick={() => setStep('pin')}
            >
              {t('scan.payNow')}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t('scan.title')} />

      <Card>
        <QrScanner onDecoded={(text) => void validate(text)} onError={setScanError} />

        {validating ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-ink-500">
            <Spinner className="h-4 w-4" />
            {t('scan.validate')}
          </div>
        ) : null}

        {scanError ? (
          <div className="mt-4">
            <ErrorBlock message={scanError} />
          </div>
        ) : null}

        <div className="mt-6 border-t border-ink-100 pt-5">
          <TextArea
            label={t('scan.pasteInstead')}
            placeholder='{"type":"BANK_TRANSFER", ...}'
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            className="font-mono text-xs"
          />
          <Button
            className="mt-3"
            variant="secondary"
            disabled={pasted.trim().length < 10 || validating}
            loading={validating}
            onClick={() => void validate(pasted.trim())}
          >
            {t('scan.validate')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
