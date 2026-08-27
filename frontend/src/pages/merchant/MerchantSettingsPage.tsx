import { useEffect, useState } from 'react';
import { KeyRound, Save } from 'lucide-react';
import { PageHeader, Card, SectionHeader } from '../../components/Card';
import { ConsoleTabs } from '../../layouts/ConsoleTabs';
import { MERCHANT_ITEMS } from '../../layouts/navigation';
import { Button } from '../../components/Button';
import { TextInput, SelectInput } from '../../components/Field';
import { CopyField } from '../../components/CopyField';
import { Modal } from '../../components/Modal';
import { ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { merchantApi } from '../../services/merchant.service';
import { accountsApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { toast } from '../../store/ui.store';

export function MerchantSettingsPage() {
  const { t } = useI18n();

  const profile = useAsyncData(() => merchantApi.me(), []);
  const accounts = useAsyncData(() => accountsApi.list(), []);

  const [callbackUrl, setCallbackUrl] = useState('');
  const [settlementId, setSettlementId] = useState('');
  const [savingCallback, setSavingCallback] = useState(false);
  const [savingSettlement, setSavingSettlement] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  const merchant = profile.data?.merchant;

  useEffect(() => {
    if (merchant) {
      setCallbackUrl(merchant.callback_url ?? '');
      setSettlementId(merchant.settlement_account_id ?? '');
    }
  }, [merchant]);

  const saveCallback = async () => {
    setSavingCallback(true);
    setError(null);
    try {
      await merchantApi.updateCallbackUrl(callbackUrl.trim() || null);
      toast.success(t('common.save'));
      await profile.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSavingCallback(false);
    }
  };

  const saveSettlement = async () => {
    setSavingSettlement(true);
    setError(null);
    try {
      await merchantApi.setSettlementAccount(settlementId);
      toast.success(t('common.save'));
      await profile.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSavingSettlement(false);
    }
  };

  const rotate = async () => {
    setRotating(true);
    try {
      const { apiKey } = await merchantApi.rotateApiKey();
      setNewKey(apiKey);
      await profile.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRotating(false);
    }
  };

  if (profile.loading && !profile.data) {
    return (
      <div>
        <ConsoleTabs items={MERCHANT_ITEMS} />
        <LoadingBlock rows={4} />
      </div>
    );
  }

  if (profile.error || !merchant) {
    return (
      <div>
        <ConsoleTabs items={MERCHANT_ITEMS} />
        <ErrorBlock message={profile.error ?? t('common.error')} onRetry={() => void profile.reload()} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <ConsoleTabs items={MERCHANT_ITEMS} />
      <PageHeader title={t('merchant.settingsTitle')} subtitle={merchant.merchant_name} />

      {error ? (
        <div className="mb-4">
          <ErrorBlock message={error} />
        </div>
      ) : null}

      <div className="space-y-4">
        <Card className="space-y-4">
          <SectionHeader title={t('merchant.code')} />
          <CopyField label={t('merchant.code')} value={merchant.merchant_code} />
          <CopyField label={t('merchant.apiKeyPrefix')} value={merchant.api_key_prefix} />
          <CopyField label={t('merchant.webhookSecret')} value={merchant.webhook_secret} secret />
          <p className="text-xs text-ink-500">
            Put the webhook secret in <span className="font-mono">merchant-callback-server/.env</span> as
            <span className="font-mono"> MERCHANT_WEBHOOK_SECRET</span> so it can verify signatures.
          </p>
        </Card>

        <Card className="space-y-4">
          <SectionHeader title={t('merchant.callbackUrl')} />
          <TextInput
            value={callbackUrl}
            onChange={(event) => setCallbackUrl(event.target.value)}
            placeholder="http://localhost:4100/api/webhook/payment"
            className="font-mono text-sm"
          />
          <Button loading={savingCallback} icon={<Save className="h-4 w-4" />} onClick={() => void saveCallback()}>
            {t('common.save')}
          </Button>
        </Card>

        <Card className="space-y-4">
          <SectionHeader title={t('merchant.settlementAccount')} />
          <SelectInput value={settlementId} onChange={(event) => setSettlementId(event.target.value)}>
            {(accounts.data?.accounts ?? []).map((account) => (
              <option key={account.id} value={account.id}>
                {account.account_name} · {account.account_number}
              </option>
            ))}
          </SelectInput>
          <Button
            loading={savingSettlement}
            disabled={!settlementId}
            icon={<Save className="h-4 w-4" />}
            onClick={() => void saveSettlement()}
          >
            {t('common.save')}
          </Button>
        </Card>

        <Card className="space-y-3">
          <SectionHeader title={t('merchant.rotateApiKey')} subtitle={t('merchant.rotateWarning')} />
          <Button
            variant="danger"
            loading={rotating}
            icon={<KeyRound className="h-4 w-4" />}
            onClick={() => void rotate()}
          >
            {t('merchant.rotateApiKey')}
          </Button>
        </Card>
      </div>

      <Modal open={!!newKey} onClose={() => setNewKey(null)} title={t('merchant.rotateApiKey')}>
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm font-medium text-amber-800">
            {t('merchant.apiKeyOnce')}
          </div>
          <CopyField label="API key" value={newKey} />
          <Button fullWidth onClick={() => setNewKey(null)}>
            {t('common.done')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
