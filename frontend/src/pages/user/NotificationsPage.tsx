import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BellRing, CheckCheck, Info, Store } from 'lucide-react';
import { PageHeader } from '../../components/Card';
import { Button } from '../../components/Button';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { notificationsApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useRealtime } from '../../hooks/useRealtime';
import { useI18n } from '../../i18n';
import { formatDateTime } from '../../utils/format';
import type { NotificationType } from '../../types';

const ICONS: Record<NotificationType, typeof Info> = {
  TRANSFER_IN: ArrowDownLeft,
  TRANSFER_OUT: ArrowUpRight,
  PAYMENT_RECEIVED: Store,
  PAYMENT_SENT: Store,
  SYSTEM: Info,
};

export function NotificationsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const list = useAsyncData(() => notificationsApi.list({ page, pageSize: 20 }), [page]);
  useRealtime(['notifications'], () => void list.reload());

  const markAll = async () => {
    setBusy(true);
    try {
      await notificationsApi.markAllRead();
      await list.reload();
    } finally {
      setBusy(false);
    }
  };

  const open = async (id: string, isRead: boolean) => {
    if (isRead) return;
    await notificationsApi.markRead(id).catch(() => undefined);
    await list.reload();
  };

  const unread = list.data?.unreadCount ?? 0;

  return (
    <div>
      <PageHeader
        title={t('notif.title')}
        subtitle={unread > 0 ? `${unread} ${t('notif.unread')}` : undefined}
        action={
          unread > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              loading={busy}
              icon={<CheckCheck className="h-4 w-4" />}
              onClick={() => void markAll()}
            >
              {t('notif.markAllRead')}
            </Button>
          ) : undefined
        }
      />

      {list.loading && !list.data ? (
        <LoadingBlock rows={5} />
      ) : list.error ? (
        <ErrorBlock message={list.error} onRetry={() => void list.reload()} />
      ) : (list.data?.items.length ?? 0) === 0 ? (
        <EmptyState title={t('notif.empty')} icon={<BellRing className="h-6 w-6" />} />
      ) : (
        <>
          <div className="card overflow-hidden p-0">
            {list.data!.items.map((notification) => {
              const Icon = ICONS[notification.type] ?? Info;
              return (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => void open(notification.id, notification.is_read)}
                  className={[
                    'flex w-full items-start gap-3.5 border-b border-ink-100 px-4 py-3.5 text-left transition last:border-0',
                    notification.is_read ? 'bg-white hover:bg-ink-50' : 'bg-brand-50/50 hover:bg-brand-50',
                  ].join(' ')}
                >
                  <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white text-brand-600 shadow-sm">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-ink-900">{notification.title}</p>
                      {!notification.is_read ? (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-sm text-ink-600">{notification.message}</p>
                    <p className="mt-1 text-xs text-ink-400">
                      {formatDateTime(notification.created_at, locale)}
                    </p>
                  </div>
                </button>
              );
            })}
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
