import { AdminListShell } from './AdminListShell';
import { StatusBadge } from '../../components/StatusBadge';
import { adminApi } from '../../services/admin.service';
import { useI18n } from '../../i18n';
import { formatDate } from '../../utils/format';
import type { Column } from '../../components/DataTable';
import type { AdminMerchantRow } from '../../types';

export function AdminMerchantsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const columns: Column<AdminMerchantRow>[] = [
    {
      key: 'name',
      header: t('merchant.merchantName'),
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.merchant_name}</p>
          <p className="font-mono text-xs text-ink-500">{row.merchant_code}</p>
        </div>
      ),
    },
    {
      key: 'owner',
      header: t('admin.holder'),
      render: (row) => (
        <div>
          <p className="text-sm">{row.profiles?.full_name ?? '-'}</p>
          <p className="text-xs text-ink-500">{row.profiles?.email ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'callback',
      header: t('merchant.callbackUrl'),
      render: (row) => (
        <span className="break-all font-mono text-xs text-ink-500">{row.callback_url ?? t('common.notSet')}</span>
      ),
    },
    {
      key: 'key',
      header: t('merchant.apiKeyPrefix'),
      render: (row) => <span className="font-mono text-xs">{row.api_key_prefix}</span>,
    },
    { key: 'status', header: t('common.status'), render: (row) => <StatusBadge status={row.status} size="sm" /> },
    {
      key: 'created',
      header: t('txn.createdAt'),
      render: (row) => <span className="text-xs text-ink-500">{formatDate(row.created_at, locale)}</span>,
    },
  ];

  return (
    <AdminListShell<AdminMerchantRow>
      title={t('admin.merchantsTitle')}
      columns={columns}
      rowKey={(row) => row.id}
      searchPlaceholder={`${t('merchant.merchantName')} / ${t('merchant.code')}`}
      filterLabel={t('common.status')}
      filterOptions={[
        { value: 'ACTIVE', label: t('status.ACTIVE') },
        { value: 'SUSPENDED', label: t('status.SUSPENDED') },
      ]}
      fetch={(query) =>
        adminApi.merchants({
          page: query.page,
          pageSize: query.pageSize,
          search: query.search,
          status: query.filter,
        })
      }
    />
  );
}
