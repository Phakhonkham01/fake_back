import { db } from '../config/supabase';
import { ApiError } from '../utils/ApiError';
import { range, paginated, type Paginated } from '../utils/http';
import type { Notification, NotificationType } from '../types';

export async function createNotification(input: {
  userId: string;
  title: string;
  message: string;
  type?: NotificationType;
  metadata?: Record<string, unknown>;
}): Promise<Notification> {
  const { data, error } = await db
    .from('notifications')
    .insert({
      user_id: input.userId,
      title: input.title,
      message: input.message,
      type: input.type ?? 'SYSTEM',
      metadata: input.metadata ?? {},
    })
    .select('*')
    .single<Notification>();

  if (error) throw ApiError.internal('NOTIFICATION_CREATE_FAILED', error.message);
  return data;
}

export async function listNotifications(
  userId: string,
  opts: { page: number; pageSize: number; unreadOnly?: boolean },
): Promise<Paginated<Notification> & { unreadCount: number }> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('notifications')
    .select('*', { count: 'exact' })
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.unreadOnly) query = query.eq('is_read', false);

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('NOTIFICATION_LIST_FAILED', error.message);

  const { count: unreadCount, error: unreadError } = await db
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (unreadError) throw ApiError.internal('NOTIFICATION_COUNT_FAILED', unreadError.message);

  return {
    ...paginated((data ?? []) as Notification[], opts.page, opts.pageSize, count ?? 0),
    unreadCount: unreadCount ?? 0,
  };
}

export async function markRead(userId: string, notificationId: string): Promise<Notification> {
  const { data, error } = await db
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle<Notification>();

  if (error) throw ApiError.internal('NOTIFICATION_UPDATE_FAILED', error.message);
  if (!data) throw ApiError.notFound('NOTIFICATION_NOT_FOUND');
  return data;
}

export async function markAllRead(userId: string): Promise<number> {
  const { data, error } = await db
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false)
    .select('id');

  if (error) throw ApiError.internal('NOTIFICATION_UPDATE_FAILED', error.message);
  return (data ?? []).length;
}
