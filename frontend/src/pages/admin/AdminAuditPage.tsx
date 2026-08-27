import { AdminListShell } from './AdminListShell';
import { adminApi, type AuditRow } from '../../services/admin.service';
import { useI18n } from '../../i18n';
import { formatDateTime, truncate } from '../../utils/format';
import type { Column } from '../../components/DataTable';

export function AdminAuditPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const columns: Column<AuditRow>[] = [
    {
      key: 'action',
      header: t('admin.action'),
      render: (row) => (
        <span className="rounded-full bg-ink-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-700">
          {row.action}
        </span>
      ),
    },
    {
      key: 'actor',
      header: t('auth.fullName'),
      render: (row) => (
        <div>
          <p className="text-sm">{row.profiles?.full_name ?? 'system'}</p>
          <p className="text-xs text-ink-500">{row.profiles?.email ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'entity',
      header: t('admin.entity'),
      render: (row) => (
        <div>
          <p className="text-xs">{row.entity_type ?? '-'}</p>
          <p className="font-mono text-[11px] text-ink-400">{truncate(row.entity_id ?? '', 20)}</p>
        </div>
      ),
    },
    {
      key: 'meta',
      header: t('merchant.payload'),
      render: (row) => (
        <span className="break-all font-mono text-[11px] text-ink-500">
          {truncate(JSON.stringify(row.metadata ?? {}), 70)}
        </span>
      ),
    },
    {
      key: 'ip',
      header: t('admin.ip'),
      render: (row) => <span className="font-mono text-xs">{row.ip_address ?? '-'}</span>,
    },
    {
      key: 'created',
      header: t('txn.createdAt'),
      render: (row) => <span className="text-xs text-ink-500">{formatDateTime(row.created_at, locale)}</span>,
    },
  ];

  return (
    <AdminListShell<AuditRow>
      title={t('admin.auditTitle')}
      columns={columns}
      rowKey={(row) => row.id}
      searchPlaceholder={t('admin.action')}
      fetch={(query) =>
        adminApi.auditLogs({ page: query.page, pageSize: query.pageSize, search: query.search })
      }
    />
  );
}
