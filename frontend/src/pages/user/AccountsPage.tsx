import { useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { PageHeader } from '../../components/Card';
import { AccountCard } from '../../components/BalanceCard';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { TextInput } from '../../components/Field';
import { ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { accountsApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { toast } from '../../store/ui.store';
import { formatAmount, formatDate } from '../../utils/format';

export function AccountsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const accounts = useAsyncData(() => accountsApi.list(), []);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setSaving(true);
    setError(null);
    try {
      const account = await accountsApi.create(name.trim());
      toast.success(`${t('accounts.created')}: ${account.account_number}`);
      setOpen(false);
      setName('');
      await accounts.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={t('accounts.title')}
        subtitle={t('accounts.subtitle')}
        action={
          <Button icon={<PlusCircle className="h-4 w-4" />} onClick={() => setOpen(true)}>
            {t('accounts.open')}
          </Button>
        }
      />

      {accounts.loading && !accounts.data ? (
        <LoadingBlock rows={3} />
      ) : accounts.error ? (
        <ErrorBlock message={accounts.error} onRetry={() => void accounts.reload()} />
      ) : (
        <>
          <div className="card mb-4 flex items-center justify-between p-4">
            <p className="text-sm text-ink-500">{t('dashboard.totalBalance')}</p>
            <p className="text-xl font-bold tabular text-ink-900">
              {formatAmount(accounts.data?.totalBalance ?? 0)}
              <span className="ml-1.5 text-sm font-semibold text-ink-400">LAK</span>
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(accounts.data?.accounts ?? []).map((account) => (
              <div key={account.id}>
                <AccountCard account={account} />
                <p className="mt-1.5 px-1 text-xs text-ink-400">
                  {t('accounts.opened')}: {formatDate(account.created_at, locale)}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('accounts.open')}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={() => setOpen(false)} disabled={saving}>
              {t('common.cancel')}
            </Button>
            <Button fullWidth loading={saving} disabled={name.trim().length < 3} onClick={() => void create()}>
              {t('common.confirm')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <TextInput
            label={t('accounts.accountName')}
            placeholder={t('accounts.accountNamePlaceholder')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={error ?? undefined}
            hint={t('accounts.newAccountNote')}
            autoFocus
          />
        </div>
      </Modal>
    </div>
  );
}
