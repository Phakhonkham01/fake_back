import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt, Search } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { ConsoleTabs } from '../../layouts/ConsoleTabs';
import { MERCHANT_ITEMS } from '../../layouts/navigation';
import { Button } from '../../components/Button';
import { TextInput, SelectInput } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { DataTable, type Column } from '../../components/DataTable';
import { Pagination } from '../../components/Pagination';
import { ErrorBlock } from '../../components/Feedback';
import { merchantApi } from '../../services/merchant.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useDebounced } from '../../hooks/useDebounced';
import { useRealtime } from '../../hooks/useRealtime';
import { useI18n } from '../../i18n';
import { formatAmount, formatDateTime } from '../../utils/format';
import type { PaymentRequest } from '../../types';

const STATUSES = ['PENDING', 'SUCCESS', 'EXPIRED', 'CANCELLED'] as const;

export function PaymentsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 400);

  const list = useAsyncData(
    () =>
      merchantApi.payments({
        page,
        pageSize: 20,
        status: status || undefined,
        search: debounced.trim() || undefined,
      }),
    [page, status, debounced],
  );

  useRealtime(['payment_requests'], () => void list.reload());

  const columns: Column<PaymentRequest>[] = [
    {
      key: 'reference',
      header: t('common.reference'),
      render: (row) => (
        <Link to={`/merchant/payments/${row.id}`} className="font-mono text-sm font-semibold text-brand-700">
          {row.payment_reference}
        </Link>
      ),
    },
    {
      key: 'order',
      header: t('merchant.orderId'),
      render: (row) => <span className="font-mono text-xs text-ink-500">{row.order_id ?? '-'}</span>,
    },
    {
      key: 'amount',
      header: t('common.amount'),
      align: 'right',
      render: (row) => <span className="font-bold tabular">{formatAmount(row.amount)}</span>,
    },
    { key: 'status', header: t('common.status'), render: (row) => <StatusBadge status={row.status} size="sm" /> },
    {
      key: 'txn',
      header: t('nav.transactions'),
      render: (row) => (
        <span className="font-mono text-xs text-ink-500">{row.transaction_reference ?? '-'}</span>
      ),
    },
    {
      key: 'created',
      header: t('txn.createdAt'),
      render: (row) => <span className="text-xs text-ink-500">{formatDateTime(row.created_at, locale)}</span>,
    },
  ];

  return (
    <div>
      <ConsoleTabs items={MERCHANT_ITEMS} />
      <PageHeader
        title={t('merchant.paymentsTitle')}
        action={
          <Link to="/merchant/payment/create">
            <Button icon={<Receipt className="h-4 w-4" />}>{t('merchant.createPayment')}</Button>
          </Link>
        }
      />

      <Card className="mb-4 grid gap-3 sm:grid-cols-2">
        <TextInput
          placeholder={`${t('common.reference')} / ${t('merchant.orderId')}`}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          leading={<Search className="h-4 w-4" />}
        />
        <SelectInput
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('common.all')}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`status.${value}` as 'status.SUCCESS')}
            </option>
          ))}
        </SelectInput>
      </Card>

      {list.error ? (
        <ErrorBlock message={list.error} onRetry={() => void list.reload()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={list.data?.items ?? []}
            loading={list.loading && !list.data}
            emptyTitle={t('merchant.noPayments')}
            rowKey={(row) => row.id}
          />
          {list.data ? (
            <Pagination
              page={list.data.page}
              totalPages={list.data.totalPages}
              total={list.data.total}
              onChange={setPage}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
