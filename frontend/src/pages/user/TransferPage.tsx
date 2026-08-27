import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Search, ScanLine, UserCheck } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { AmountInput } from '../../components/AmountInput';
import { AccountSelect } from '../../components/AccountSelect';
import { PinPad } from '../../components/PinPad';
import { ResultScreen } from '../../components/ResultScreen';
import { ErrorBlock, LoadingBlock, Spinner } from '../../components/Feedback';
import { accountsApi, transfersApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useDebounced } from '../../hooks/useDebounced';
import { useI18n } from '../../i18n';
import { errorMessage, toApiError } from '../../utils/errors';
import { newIdempotencyKey } from '../../utils/idempotency';
import { formatAmount, formatDateTime } from '../../utils/format';
import type { AccountLookup, TransferResult } from '../../types';

type Step = 'form' | 'pin' | 'result';

const QUICK_AMOUNTS = [20_000, 50_000, 100_000, 500_000, 1_000_000];
const ACCOUNT_PATTERN = /^LAO-\d{9}$/;

export function TransferPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const accounts = useAsyncData(() => accountsApi.list(), []);

  const [step, setStep] = useState<Step>('form');
  const [senderAccountId, setSenderAccountId] = useState('');
  const [receiverNumber, setReceiverNumber] = useState(params.get('to')?.toUpperCase() ?? '');
  const [amount, setAmount] = useState<number | null>(null);
  const [description, setDescription] = useState('');

  const [receiver, setReceiver] = useState<AccountLookup | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [idempotencyKey, setIdempotencyKey] = useState(() => newIdempotencyKey('transfer'));
  const [submitting, setSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [result, setResult] = useState<TransferResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const accountList = accounts.data?.accounts ?? [];
  const sender = accountList.find((a) => a.id === senderAccountId) ?? null;

  // Default to the primary account once accounts load.
  useEffect(() => {
    if (!senderAccountId && accountList.length > 0) {
      const preferred = accountList.find((a) => a.status === 'ACTIVE') ?? accountList[0]!;
      setSenderAccountId(preferred.id);
    }
  }, [accountList, senderAccountId]);

  const normalizedNumber = receiverNumber.trim().toUpperCase();
  const debouncedNumber = useDebounced(normalizedNumber, 500);

  // Look the receiver up as soon as a complete account number is typed.
  useEffect(() => {
    if (!ACCOUNT_PATTERN.test(debouncedNumber)) {
      setReceiver(null);
      setLookupError(null);
      return;
    }

    let active = true;
    setLookupBusy(true);
    setLookupError(null);

    accountsApi
      .lookup(debouncedNumber)
      .then((found) => {
        if (!active) return;
        setReceiver(found);
        if (found.is_own) setLookupError(t('transfer.selfTransfer'));
      })
      .catch((error) => {
        if (!active) return;
        setReceiver(null);
        setLookupError(errorMessage(error));
      })
      .finally(() => {
        if (active) setLookupBusy(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedNumber]);

  const insufficient = !!sender && amount !== null && amount > sender.balance;

  const canReview = useMemo(
    () =>
      !!senderAccountId &&
      !!receiver &&
      !receiver.is_own &&
      receiver.status === 'ACTIVE' &&
      amount !== null &&
      amount > 0 &&
      !insufficient,
    [senderAccountId, receiver, amount, insufficient],
  );

  const submit = async (pin: string) => {
    setSubmitting(true);
    setPinError(null);
    try {
      const { transaction } = await transfersApi.byAccountNumber({
        senderAccountId,
        receiverAccountNumber: normalizedNumber,
        amount: amount!,
        description: description.trim() || undefined,
        pin,
        idempotencyKey,
      });
      setResult(transaction);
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
    setStep('form');
    setAmount(null);
    setDescription('');
    setReceiverNumber('');
    setReceiver(null);
    setResult(null);
    setFailure(null);
    setPinError(null);
    setIdempotencyKey(newIdempotencyKey('transfer'));
  };

  if (accounts.loading && !accounts.data) {
    return (
      <div>
        <PageHeader title={t('transfer.title')} />
        <LoadingBlock rows={3} />
      </div>
    );
  }

  if (accounts.error) {
    return (
      <div>
        <PageHeader title={t('transfer.title')} />
        <ErrorBlock message={accounts.error} onRetry={() => void accounts.reload()} />
      </div>
    );
  }

  if (step === 'result') {
    return result ? (
      <ResultScreen
        kind="success"
        title={t('transfer.successTitle')}
        amount={result.amount}
        rows={[
          { label: t('txn.receiver'), value: result.receiver.holder_name ?? result.receiver.account_name },
          { label: t('accounts.number'), value: <span className="font-mono">{result.receiver.account_number}</span> },
          {
            label: t('common.reference'),
            value: <span className="font-mono">{result.transaction_reference}</span>,
          },
          { label: t('txn.completedAt'), value: formatDateTime(result.completed_at, locale) },
          {
            label: t('transfer.available'),
            value: `${formatAmount(result.sender.balance_after)} LAK`,
          },
        ]}
        note={result.idempotent_replay ? 'This request was a retry - the original transfer was returned.' : null}
        actions={
          <>
            <Button fullWidth onClick={() => navigate(`/transactions/${result.id}`)}>
              {t('transfer.viewReceipt')}
            </Button>
            <Button variant="secondary" fullWidth onClick={restart}>
              {t('transfer.newTransfer')}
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
              <p className="text-sm text-ink-500">{t('transfer.reviewTitle')}</p>
              <p className="truncate font-semibold text-ink-900">
                {receiver?.holder_name} · <span className="font-mono text-sm">{normalizedNumber}</span>
              </p>
            </div>
            <p className="shrink-0 text-lg font-bold tabular text-ink-900">{formatAmount(amount)} LAK</p>
          </div>
        </Card>

        <Card>
          <PinPad
            onSubmit={(pin) => void submit(pin)}
            loading={submitting}
            error={pinError}
            onCancel={() => {
              setPinError(null);
              setStep('form');
            }}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        title={t('transfer.title')}
        subtitle={t('transfer.tabAccount')}
        action={
          <Link to="/scan">
            <Button variant="secondary" size="sm" icon={<ScanLine className="h-4 w-4" />}>
              {t('transfer.tabQr')}
            </Button>
          </Link>
        }
      />

      <Card className="space-y-5">
        <AccountSelect
          accounts={accountList}
          value={senderAccountId}
          onChange={setSenderAccountId}
          label={t('transfer.from')}
        />

        <div>
          <TextInput
            label={t('transfer.to')}
            placeholder={t('transfer.toPlaceholder')}
            value={receiverNumber}
            onChange={(event) => setReceiverNumber(event.target.value.toUpperCase())}
            error={lookupError ?? undefined}
            leading={<Search className="h-4 w-4" />}
            trailing={lookupBusy ? <Spinner className="h-4 w-4" /> : undefined}
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />

          {receiver && !receiver.is_own ? (
            <div className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold uppercase tracking-wide text-emerald-700">
                  {t('transfer.receiverFound')}
                </p>
                <p className="truncate font-semibold text-ink-900">{receiver.holder_name}</p>
                <p className="truncate text-sm text-ink-500">{receiver.account_name}</p>
              </div>
            </div>
          ) : null}
        </div>

        <AmountInput
          label={t('transfer.amount')}
          value={amount}
          onChange={setAmount}
          quickAmounts={QUICK_AMOUNTS}
          error={insufficient ? t('transfer.insufficient') : undefined}
          hint={
            sender ? (
              <>
                {t('transfer.available')}:{' '}
                <span className="font-semibold tabular">{formatAmount(sender.balance)} LAK</span>
              </>
            ) : undefined
          }
        />

        <TextInput
          label={`${t('common.description')} (${t('common.optional')})`}
          placeholder={t('transfer.descriptionPlaceholder')}
          value={description}
          maxLength={200}
          onChange={(event) => setDescription(event.target.value)}
        />

        <Button
          size="lg"
          fullWidth
          disabled={!canReview}
          icon={<ArrowRight className="h-5 w-5" />}
          onClick={() => setStep('pin')}
        >
          {t('transfer.review')}
        </Button>
      </Card>
    </div>
  );
}
