import { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { PageHeader, Card } from '../../components/Card';
import { ConsoleTabs } from '../../layouts/ConsoleTabs';
import { ADMIN_ITEMS } from '../../layouts/navigation';
import { Button } from '../../components/Button';
import { TextInput, SelectInput } from '../../components/Field';
import { DataTable, type Column } from '../../components/DataTable';
import { Pagination } from '../../components/Pagination';
import { ErrorBlock } from '../../components/Feedback';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useDebounced } from '../../hooks/useDebounced';
import { useI18n } from '../../i18n';
import type { Paginated } from '../../types';

export interface AdminListQuery {
  page: number;
  pageSize: number;
  search?: string;
  filter?: string;
}

/**
 * Every admin console screen is the same shape: tabs, search, one optional
 * enum filter, a table and pagination. This shell owns that plumbing so each
 * page only declares its columns and its fetcher.
 */
export function AdminListShell<T>({
  title,
  subtitle,
  columns,
  fetch,
  rowKey,
  filterLabel,
  filterOptions,
  searchPlaceholder,
  emptyTitle,
  onRowClick,
}: {
  title: string;
  subtitle?: string;
  columns: Column<T>[];
  fetch: (query: AdminListQuery) => Promise<Paginated<T>>;
  rowKey: (row: T) => string;
  filterLabel?: string;
  filterOptions?: { value: string; label: string }[];
  searchPlaceholder?: string;
  emptyTitle?: string;
  onRowClick?: (row: T) => void;
}) {
  const { t } = useI18n();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const debounced = useDebounced(search, 400);

  const list = useAsyncData(
    () =>
      fetch({
        page,
        pageSize: 20,
        search: debounced.trim() || undefined,
        filter: filter || undefined,
      }),
    [page, debounced, filter],
  );

  return (
    <div>
      <ConsoleTabs items={ADMIN_ITEMS} />
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void list.reload()}
          >
            {t('common.refresh')}
          </Button>
        }
      />

      <Card className="mb-4 grid gap-3 sm:grid-cols-2">
        <TextInput
          placeholder={searchPlaceholder ?? t('common.search')}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          leading={<Search className="h-4 w-4" />}
        />

        {filterOptions?.length ? (
          <SelectInput
            label={filterLabel}
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('common.all')}</option>
            {filterOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectInput>
        ) : null}
      </Card>

      {list.error ? (
        <ErrorBlock message={list.error} onRetry={() => void list.reload()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={list.data?.items ?? []}
            loading={list.loading && !list.data}
            emptyTitle={emptyTitle ?? t('common.noResults')}
            rowKey={rowKey}
            onRowClick={onRowClick}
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
