import { useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { ConsoleTabs } from '../../layouts/ConsoleTabs';
import { MERCHANT_ITEMS } from '../../layouts/navigation';
import { Button } from '../../components/Button';
import { SelectInput } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { merchantApi } from '../../services/merchant.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { toast } from '../../store/ui.store';
import { formatDateTime } from '../../utils/format';
import type { WebhookLog } from '../../types';

export function MerchantWebhooksPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<WebhookLog | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const list = useAsyncData(
    () => merchantApi.webhookLogs({ page, pageSize: 20, status: status || undefined }),
    [page, status],
  );

  const retry = async (log: WebhookLog) => {
    setBusyId(log.id);
    try {
      const outcome = await merchantApi.retryWebhook(log.id);
      toast[outcome.delivered ? 'success' : 'error'](
        `${t('merchant.retryQueued')}: ${outcome.delivered ? 'HTTP ' + outcome.lastStatus : outcome.lastError ?? 'failed'}`,
      );
      await list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      await merchantApi.testWebhook();
      toast.success(t('merchant.testWebhookQueued'));
      // Delivery happens in the background; give it a moment before reloading.
      setTimeout(() => void list.reload(), 1200);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  return (
    <div>
      <ConsoleTabs items={MERCHANT_ITEMS} />
      <PageHeader
        title={t('merchant.webhooksTitle')}
        subtitle={t('merchant.webhooksSubtitle')}
        action={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={testing}
              icon={<Send className="h-4 w-4" />}
              onClick={() => void sendTest()}
            >
              {t('merchant.testWebhook')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void list.reload()}
            >
              {t('common.refresh')}
            </Button>
          </div>
        }
      />

      <Card className="mb-4 max-w-xs">
        <SelectInput
          label={t('common.status')}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('common.all')}</option>
          <option value="SUCCESS">{t('status.SUCCESS')}</option>
          <option value="FAILED">{t('status.FAILED')}</option>
        </SelectInput>
      </Card>

      {list.loading && !list.data ? (
        <LoadingBlock rows={4} />
      ) : list.error ? (
        <ErrorBlock message={list.error} onRetry={() => void list.reload()} />
      ) : (list.data?.items.length ?? 0) === 0 ? (
        <EmptyState title={t('merchant.noWebhooks')} />
      ) : (
        <>
          <div className="space-y-3">
            {list.data!.items.map((log) => (
              <Card key={log.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-ink-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-700">
                        {log.event_type}
                      </span>
                      <StatusBadge status={log.status} size="sm" />
                      <span className="text-xs text-ink-400">
                        {t('merchant.attempt')} {log.retry_count + 1}
                      </span>
                    </div>
                    <p className="mt-2 break-all font-mono text-xs text-ink-500">{log.callback_url}</p>
                    <p className="mt-1 text-xs text-ink-400">{formatDateTime(log.created_at, locale)}</p>
                    {log.error_message ? (
                      <p className="mt-1.5 text-sm font-medium text-red-600">{log.error_message}</p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <p className="text-xs text-ink-400">{t('merchant.responseStatus')}</p>
                      <p className="font-bold tabular text-ink-900">{log.response_status ?? '—'}</p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setSelected(log)}>
                      {t('merchant.payload')}
                    </Button>
                    {log.status === 'FAILED' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyId === log.id}
                        onClick={() => void retry(log)}
                      >
                        {t('merchant.retryNow')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <Pagination
            page={list.data!.page}
            totalPages={list.data!.totalPages}
            total={list.data!.total}
            onChange={setPage}
          />
        </>
      )}

      <Modal open={!!selected} onClose={() => setSelected(null)} title={t('merchant.payload')}>
        {selected ? (
          <div className="space-y-4">
            <div>
              <p className="field-label">{t('merchant.payload')}</p>
              <pre className="overflow-x-auto rounded-xl bg-ink-900 p-3.5 text-xs leading-relaxed text-emerald-200">
                {JSON.stringify(selected.request_payload, null, 2)}
              </pre>
            </div>
            <div>
              <p className="field-label">{t('merchant.responseStatus')}</p>
              <pre className="overflow-x-auto rounded-xl bg-ink-100 p-3.5 text-xs leading-relaxed text-ink-700">
                {selected.response_status ?? '—'} {selected.response_body ?? ''}
              </pre>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
