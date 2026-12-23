import { db } from '@/lib/db';
import { auditLogs } from '@/storage/database/shared/schema';

const SENSITIVE_KEYS = new Set([
  'password',
  'oldpassword',
  'newpassword',
  'otp',
  'code',
  'token',
  'authtoken',
  'verificationtoken',
  'secret',
  'tokensecret',
  'twilioauthtoken',
  'rawtoken',
]);

function sanitizeDetails(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeDetails);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeDetails(v);
      }
    }
    return out;
  }
  return value;
}

export interface AuditEntry {
  actorUserId?: number | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Persists an audit log entry after stripping sensitive fields.
 * Never throws so auditing never breaks primary request flows.
 */
export async function recordAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const sanitized = entry.details
      ? (sanitizeDetails(entry.details) as Record<string, unknown>)
      : null;

    await db.insert(auditLogs).values({
      actorUserId: entry.actorUserId ?? null,
      actorUsername: entry.actorUsername ?? null,
      actorRole: entry.actorRole ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId !== undefined && entry.entityId !== null ? String(entry.entityId) : null,
      details: sanitized,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
      createdAt: new Date(),
    });
  } catch (err) {
    console.error('[Audit] Failed to write audit log:', (err as Error).message);
  }
}
