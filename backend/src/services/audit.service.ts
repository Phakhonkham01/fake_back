import type { Request } from 'express';
import { db } from '../config/supabase';
import { logger } from '../utils/logger';

export interface AuditInput {
  userId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

export function clientIp(req: Request): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  return req.ip ?? 'unknown';
}

/**
 * Audit writes must never break the request they describe, so failures are
 * logged rather than thrown.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  const { error } = await db.from('audit_logs').insert({
    user_id: input.userId ?? null,
    action: input.action,
    entity_type: input.entityType ?? null,
    entity_id: input.entityId ?? null,
    metadata: input.metadata ?? {},
    ip_address: input.ip ?? null,
  });

  if (error) {
    logger.warn('audit log write failed', { action: input.action, message: error.message });
  }
}
