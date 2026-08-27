import { useState } from 'react';
import { AdminListShell } from './AdminListShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { adminApi } from '../../services/admin.service';
import { useI18n } from '../../i18n';
import { formatDateTime } from '../../utils/format';
import type { Column } from '../../components/DataTable';
import type { WebhookLog } from '../../types';

export function AdminWebhooksPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';
  const [selected, setSelected] = useState<WebhookLog | null>(null);

  const columns: Column<WebhookLog>[] = [
    {
      key: 'event',
      header: t('admin.action'),
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-ink-900">{row.event_type}</p>
          <p className="text-xs text-ink-500">
            {t('merchant.attempt')} {row.retry_count + 1}
          </p>
        </div>
      ),
    },
    {
      key: 'merchant',
      header: t('scan.merchant'),
      render: (row) => (
        <div>
          <p className="text-sm">{row.merchants?.merchant_name ?? '-'}</p>
          <p className="font-mono text-xs text-ink-500">{row.merchants?.merchant_code ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'url',
      header: t('merchant.callbackUrl'),
      render: (row) => <span className="break-all font-mono text-xs text-ink-500">{row.callback_url}</span>,
    },
    { key: 'status', header: t('common.status'), render: (row) => <StatusBadge status={row.status} size="sm" /> },
    {
      key: 'response',
      header: t('merchant.responseStatus'),
      align: 'right',
      render: (row) => <span className="font-bold tabular">{row.response_status ?? '-'}</span>,
    },
    {
      key: 'created',
      header: t('txn.createdAt'),
      render: (row) => <span className="text-xs text-ink-500">{formatDateTime(row.created_at, locale)}</span>,
    },
    {
      key: 'view',
      header: '',
      render: (row) => (
        <Button size="sm" variant="ghost" onClick={() => setSelected(row)}>
          {t('merchant.payload')}
        </Button>
      ),
    },
  ];

  return (
    <>
      <AdminListShell<WebhookLog>
        title={t('admin.webhooksTitle')}
        columns={columns}
        rowKey={(row) => row.id}
        searchPlaceholder={t('merchant.callbackUrl')}
        filterLabel={t('common.status')}
        filterOptions={[
          { value: 'SUCCESS', label: t('status.SUCCESS') },
          { value: 'FAILED', label: t('status.FAILED') },
        ]}
        fetch={(query) =>
          adminApi.webhookLogs({
            page: query.page,
            pageSize: query.pageSize,
            search: query.search,
            status: query.filter,
          })
        }
      />

      <Modal open={!!selected} onClose={() => setSelected(null)} title={t('merchant.payload')}>
        {selected ? (
          <div className="space-y-4">
            <pre className="overflow-x-auto rounded-xl bg-ink-900 p-3.5 text-xs leading-relaxed text-emerald-200">
              {JSON.stringify(selected.request_payload, null, 2)}
            </pre>
            <div>
              <p className="field-label">{t('merchant.responseStatus')}</p>
              <pre className="overflow-x-auto rounded-xl bg-ink-100 p-3.5 text-xs text-ink-700">
                {selected.response_status ?? '-'} {selected.response_body ?? selected.error_message ?? ''}
              </pre>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
