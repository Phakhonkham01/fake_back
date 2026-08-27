import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { CopyField } from '../../components/CopyField';
import { ErrorBlock } from '../../components/Feedback';
import { merchantApi } from '../../services/merchant.service';
import { useAuthStore } from '../../store/auth.store';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { toast } from '../../store/ui.store';

const DEFAULT_CALLBACK = 'http://localhost:4100/api/webhook/payment';

export function MerchantRegisterPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const refreshProfile = useAuthStore((s) => s.refreshProfile);

  const [name, setName] = useState('');
  const [callbackUrl, setCallbackUrl] = useState(DEFAULT_CALLBACK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [merchantCode, setMerchantCode] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await merchantApi.register(name.trim(), callbackUrl.trim() || null);
      setApiKey(result.apiKey);
      setMerchantCode(result.merchant.merchant_code);
      toast.success(t('merchant.created'));
      // The role changed server-side; pull the fresh profile so nav updates.
      await refreshProfile();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (apiKey) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title={t('merchant.created')} subtitle={merchantCode ?? undefined} />
        <Card className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm font-medium text-amber-800">
            {t('merchant.apiKeyOnce')}
          </div>
          <CopyField label="API key" value={apiKey} secret={false} />
          <Button fullWidth onClick={() => navigate('/merchant/dashboard', { replace: true })}>
            {t('merchant.dashboard')}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title={t('merchant.becomeTitle')} subtitle={t('merchant.becomeBody')} />

      <Card className="space-y-5">
        <TextInput
          label={t('merchant.merchantName')}
          placeholder="Demo Coffee Shop"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
        />

        <TextInput
          label={`${t('merchant.callbackUrl')} (${t('common.optional')})`}
          placeholder={DEFAULT_CALLBACK}
          value={callbackUrl}
          onChange={(event) => setCallbackUrl(event.target.value)}
          hint="The mock merchant callback server listens here by default."
          className="font-mono text-sm"
        />

        {error ? <ErrorBlock message={error} /> : null}

        <Button
          size="lg"
          fullWidth
          loading={busy}
          disabled={name.trim().length < 3}
          icon={<Store className="h-5 w-5" />}
          onClick={() => void submit()}
        >
          {t('merchant.create')}
        </Button>
      </Card>
    </div>
  );
}
