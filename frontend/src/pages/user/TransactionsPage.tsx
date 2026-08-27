import { useState } from 'react';
import { Search } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { TextInput, SelectInput } from '../../components/Field';
import { TransactionRow } from '../../components/TransactionRow';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { accountsApi, transfersApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useDebounced } from '../../hooks/useDebounced';
import { useI18n } from '../../i18n';

const TYPES = ['ACCOUNT_TRANSFER', 'QR_TRANSFER', 'MERCHANT_PAYMENT'] as const;
const STATUSES = ['SUCCESS', 'PENDING', 'PROCESSING', 'FAILED', 'CANCELLED'] as const;

export function TransactionsPage() {
  const { t } = useI18n();

  const [page, setPage] = useState(1);
  const [accountId, setAccountId] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [direction, setDirection] = useState('');
  const [search, setSearch] = useState('');

  const debouncedSearch = useDebounced(search, 400);

  const accounts = useAsyncData(() => accountsApi.list(), []);

  const list = useAsyncData(
    () =>
      transfersApi.transactions({
        page,
        pageSize: 20,
        accountId: accountId || undefined,
        type: type || undefined,
        status: status || undefined,
        direction: (direction || undefined) as 'IN' | 'OUT' | undefined,
        search: debouncedSearch.trim() || undefined,
      }),
    [page, accountId, type, status, direction, debouncedSearch],
  );

  // Any filter change starts a fresh page 1.
  const setFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };

  return (
    <div>
      <PageHeader title={t('txn.title')} subtitle={t('txn.subtitle')} />

      <Card className="mb-4 space-y-4">
        <TextInput
          placeholder={t('txn.searchPlaceholder')}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          leading={<Search className="h-4 w-4" />}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectInput
            label={t('txn.filterAccount')}
            value={accountId}
            onChange={(event) => setFilter(setAccountId)(event.target.value)}
          >
            <option value="">{t('common.all')}</option>
            {(accounts.data?.accounts ?? []).map((account) => (
              <option key={account.id} value={account.id}>
                {account.account_number}
              </option>
            ))}
          </SelectInput>

          <SelectInput
            label={t('txn.filterType')}
            value={type}
            onChange={(event) => setFilter(setType)(event.target.value)}
          >
            <option value="">{t('common.all')}</option>
            {TYPES.map((value) => (
              <option key={value} value={value}>
                {t(`txn.type.${value}` as 'txn.type.ACCOUNT_TRANSFER')}
              </option>
            ))}
          </SelectInput>

          <SelectInput
            label={t('txn.filterStatus')}
            value={status}
            onChange={(event) => setFilter(setStatus)(event.target.value)}
          >
            <option value="">{t('common.all')}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`status.${value}` as 'status.SUCCESS')}
              </option>
            ))}
          </SelectInput>

          <SelectInput
            label={t('txn.filterDirection')}
            value={direction}
            onChange={(event) => setFilter(setDirection)(event.target.value)}
          >
            <option value="">{t('common.all')}</option>
            <option value="IN">{t('txn.in')}</option>
            <option value="OUT">{t('txn.out')}</option>
          </SelectInput>
        </div>
      </Card>

      {list.loading && !list.data ? (
        <LoadingBlock rows={5} />
      ) : list.error ? (
        <ErrorBlock message={list.error} onRetry={() => void list.reload()} />
      ) : (list.data?.items.length ?? 0) === 0 ? (
        <EmptyState title={t('common.noResults')} />
      ) : (
        <>
          <div className="card overflow-hidden p-0">
            {list.data!.items.map((txn) => (
              <TransactionRow key={txn.id} txn={txn} to={`/transactions/${txn.id}`} />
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
    </div>
  );
}
