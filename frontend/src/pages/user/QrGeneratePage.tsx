import { useEffect, useState } from 'react';
import { QrCode, RefreshCw } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { TextInput, SelectInput } from '../../components/Field';
import { AmountInput } from '../../components/AmountInput';
import { AccountSelect } from '../../components/AccountSelect';
import { QrDisplay } from '../../components/QrDisplay';
import { ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { accountsApi, qrApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { formatAmount } from '../../utils/format';

const EXPIRY_OPTIONS = [
  { value: '', labelKey: 'qr.expiryNever' },
  { value: '300', label: '5 min' },
  { value: '900', label: '15 min' },
  { value: '3600', label: '1 h' },
  { value: '86400', label: '24 h' },
] as const;

export function QrGeneratePage() {
  const { t } = useI18n();

  const accounts = useAsyncData(() => accountsApi.list(), []);
  const accountList = accounts.data?.accounts ?? [];

  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [reference, setReference] = useState('');
  const [expiry, setExpiry] = useState('');

  const [payload, setPayload] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accountId && accountList.length > 0) {
      setAccountId((accountList.find((a) => a.status === 'ACTIVE') ?? accountList[0]!).id);
    }
  }, [accountList, accountId]);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await qrApi.generate({
        accountId,
        amount: amount ?? null,
        reference: reference.trim() ? reference.trim().toUpperCase() : null,
        expiresInSeconds: expiry ? Number(expiry) : null,
      });
      setPayload(result.payload);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const selected = accountList.find((a) => a.id === accountId) ?? null;

  if (accounts.loading && !accounts.data) {
    return (
      <div>
        <PageHeader title={t('qr.generateTitle')} />
        <LoadingBlock rows={3} />
      </div>
    );
  }

  if (accounts.error) {
    return (
      <div>
        <PageHeader title={t('qr.generateTitle')} />
        <ErrorBlock message={accounts.error} onRetry={() => void accounts.reload()} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t('qr.generateTitle')} subtitle={t('qr.generateSubtitle')} />

      {payload ? (
        <Card className="mb-4">
          <QrDisplay
            payload={payload}
            filename={`laobank-${selected?.account_number ?? 'qr'}`}
            caption={
              <div>
                <p className="font-bold text-ink-900">{selected?.account_name}</p>
                <p className="font-mono text-sm text-ink-500">{selected?.account_number}</p>
                {amount ? (
                  <p className="mt-2 text-2xl font-bold tabular text-brand-700">
                    {formatAmount(amount)}
                    <span className="ml-1.5 text-sm font-semibold text-ink-400">LAK</span>
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-ink-500">{t('qr.fixedAmountHint')}</p>
                )}
              </div>
            }
          />
          <p className="mt-4 text-center text-xs text-ink-400">{t('qr.shareHint')}</p>
          <Button
            className="mt-4"
            variant="ghost"
            fullWidth
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => setPayload(null)}
          >
            {t('qr.regenerate')}
          </Button>
        </Card>
      ) : (
        <Card className="space-y-5">
          <AccountSelect
            accounts={accountList}
            value={accountId}
            onChange={setAccountId}
            label={t('qr.account')}
            showBalance={false}
          />

          <AmountInput
            label={`${t('qr.fixedAmount')} (${t('common.optional')})`}
            value={amount}
            onChange={setAmount}
            hint={t('qr.fixedAmountHint')}
            quickAmounts={[20_000, 50_000, 100_000]}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label={`${t('qr.reference')} (${t('common.optional')})`}
              placeholder="QR-ABC123"
              value={reference}
              maxLength={32}
              onChange={(event) => setReference(event.target.value.toUpperCase())}
              className="font-mono"
            />
            <SelectInput
              label={t('qr.expiry')}
              value={expiry}
              onChange={(event) => setExpiry(event.target.value)}
            >
              {EXPIRY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {'labelKey' in option ? t(option.labelKey) : option.label}
                </option>
              ))}
            </SelectInput>
          </div>

          {error ? <ErrorBlock message={error} /> : null}

          <Button
            size="lg"
            fullWidth
            loading={busy}
            disabled={!accountId}
            icon={<QrCode className="h-5 w-5" />}
            onClick={() => void generate()}
          >
            {t('qr.generate')}
          </Button>
        </Card>
      )}
    </div>
  );
}
