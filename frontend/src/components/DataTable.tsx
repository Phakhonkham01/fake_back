import type { ReactNode } from 'react';
import { LoadingBlock, EmptyState } from './Feedback';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

/**
 * Table for the admin/merchant consoles. Scrolls horizontally on narrow
 * screens rather than collapsing, so column alignment stays readable.
 */
export function DataTable<T>({
  columns,
  rows,
  loading,
  emptyTitle,
  emptyBody,
  rowKey,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  emptyTitle: string;
  emptyBody?: string;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
}) {
  if (loading) return <LoadingBlock rows={4} />;
  if (rows.length === 0) return <EmptyState title={emptyTitle} body={emptyBody} />;

  return (
    <div className="card overflow-hidden p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-ink-100 bg-ink-50/70">
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={[
                    'whitespace-nowrap px-4 py-3 text-[12px] font-semibold uppercase tracking-wide text-ink-500',
                    column.align === 'right' ? 'text-right' : 'text-left',
                  ].join(' ')}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={[
                  'border-b border-ink-100 last:border-0',
                  onRowClick ? 'cursor-pointer transition hover:bg-brand-50/40' : '',
                ].join(' ')}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={[
                      'px-4 py-3 align-middle text-ink-700',
                      column.align === 'right' ? 'text-right' : 'text-left',
                      column.className ?? '',
                    ].join(' ')}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
