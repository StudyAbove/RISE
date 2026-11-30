import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';

import { DEV_SKIP_AUTH } from '../lib/devFlags';
import { supabase } from '../lib/supabase';

export type PendingBreakRow = {
  user_id: string;
  client_session_id: string;
  assignment_id: string;
  break_type: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
};

const activeUploads = new Map<string, Promise<number>>();

const LAST_USER_KEY = 'rise:pending-breaks:last-user:v1';

/** Best effort: failing to remember must not block saving or uploading. */
function rememberUser(userId: string | null): void {
  try {
    if (Storage.getItemSync(LAST_USER_KEY) === userId) return;

    if (userId) {
      Storage.setItemSync(LAST_USER_KEY, userId);
    } else {
      Storage.removeItemSync(LAST_USER_KEY);
    }
  } catch (error) {
    console.log('Could not remember the signed-in account:', error);
  }
}

/**
 * The account a new break should be queued for. Login tokens expire after
 * about an hour and cannot renew without service, so an offline renewal
 * failure falls back to the last account confirmed online. Supabase keeps
 * the login saved in that case and only signs out when renewal is refused,
 * so uploads still wait until the account is verified again.
 */
export async function resolveQueueUserId(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  const userId = data.session?.user.id ?? null;

  if (userId) {
    rememberUser(userId);
    return userId;
  }

  if (error && isAuthRetryableFetchError(error)) {
    return Storage.getItemSync(LAST_USER_KEY);
  }

  // Signed out, or the login was refused: never queue under a stale account.
  rememberUser(null);
  if (error) throw error;
  return null;
}

function storageKey(userId: string): string {
  return `rise:pending-breaks:v1:${userId}`;
}

function readPending(userId: string): PendingBreakRow[] {
  const saved = Storage.getItemSync(storageKey(userId));
  if (!saved) return [];

  const rows: unknown = JSON.parse(saved);

  if (
    !Array.isArray(rows) ||
    !rows.every(
      (row) =>
        row !== null &&
        typeof row === 'object' &&
        row.user_id === userId &&
        typeof row.client_session_id === 'string',
    )
  ) {
    // Preserve unreadable data instead of silently overwriting it.
    throw new Error('Could not read pending break records.');
  }

  return rows as PendingBreakRow[];
}

/** Write locally before attempting any network upload. */
export function queueBreakSession(row: PendingBreakRow): void {
  if (!row.user_id.trim()) {
    throw new Error('An account is required to queue a break.');
  }

  const pending = readPending(row.user_id);

  if (
    pending.some(
      (saved) => saved.client_session_id === row.client_session_id,
    )
  ) {
    return;
  }

  Storage.setItemSync(
    storageKey(row.user_id),
    JSON.stringify([...pending, row]),
  );
}

type RejectedBreak = {
  row: PendingBreakRow;
  reason: string;
  rejectedAt: string;
};

/** Preserve rejected records separately before removing them from pending. */
function preserveRejectedBreak(
  row: PendingBreakRow,
  reason: string,
): void {
  const key = `rise:rejected-breaks:v1:${row.user_id}`;
  const saved = Storage.getItemSync(key);
  const parsed: unknown = saved ? JSON.parse(saved) : [];

  if (
    !Array.isArray(parsed) ||
    !parsed.every(
      (entry) =>
        entry !== null &&
        typeof entry === 'object' &&
        entry.row !== null &&
        typeof entry.row === 'object' &&
        entry.row.user_id === row.user_id &&
        typeof entry.row.client_session_id === 'string',
    )
  ) {
    throw new Error('Could not read rejected break records.');
  }

  const rejected = parsed as RejectedBreak[];

  if (
    !rejected.some(
      (entry) =>
        entry.row.client_session_id === row.client_session_id,
    )
  ) {
    Storage.setItemSync(
      key,
      JSON.stringify([
        ...rejected,
        { row, reason, rejectedAt: new Date().toISOString() },
      ]),
    );
  }

  // Re-read to preserve any breaks queued during the request.
  Storage.setItemSync(
    storageKey(row.user_id),
    JSON.stringify(
      readPending(row.user_id).filter(
        (entry) =>
          entry.client_session_id !== row.client_session_id,
      ),
    ),
  );
}

async function permanentRejectionReason(
  row: PendingBreakRow,
  error: unknown,
): Promise<string | null> {
  const code =
    error !== null &&
    typeof error === 'object' &&
    'code' in error &&
    typeof error.code === 'string'
      ? error.code
      : null;

  // These reject this record's references or values.
  if (
    code !== null &&
    ['23503', '23514', '23502', '22P02', '22007', '22008', '22003']
      .includes(code)
  ) {
    return code;
  }

  // A deleted assignment may fail the ownership policy before its
  // foreign-key check. A permission error alone is not enough evidence.
  if (code === '42501') {
    const { data, error: lookupError } = await supabase
      .from('assignments')
      .select('id')
      .eq('id', row.assignment_id)
      .eq('user_id', row.user_id)
      .maybeSingle();

    if (lookupError || data !== null) return null;

    const { data: auth, error: authError } =
      await supabase.auth.getSession();

    if (!authError && auth.session?.user.id === row.user_id) {
      return 'assignment_unavailable';
    }
  }

  // Unknown, connection, and authentication failures remain retryable.
  return null;
}

async function uploadPending(userId: string): Promise<number> {
  let uploaded = 0;

  for (const row of readPending(userId)) {
    try {
      // Stop if the account changed while records were being uploaded.
      const { data, error: authError } = await supabase.auth.getSession();

      if (authError || data.session?.user.id !== userId) break;

      const { error } = await supabase.from('break_sessions').upsert(
        row,
        {
          onConflict: 'user_id,client_session_id',
          ignoreDuplicates: true,
        },
      );

      if (error) {
        const reason = await permanentRejectionReason(row, error);

        if (reason !== null) {
          preserveRejectedBreak(row, reason);
          continue;
        }

        break;
      }

      // Re-read so breaks added during this upload are preserved.
      const remaining = readPending(userId).filter(
        (saved) =>
          saved.client_session_id !== row.client_session_id,
      );

      Storage.setItemSync(
        storageKey(userId),
        JSON.stringify(remaining),
      );

      uploaded += 1;
    } catch {
      // Keep the record for the next attempt, including uncertain responses.
      // The database's unique session ID prevents duplicate recordings.
      break;
    }
  }

  return uploaded;
}

/** Retry only the signed-in account's queue, one upload job at a time. */
export async function flushPendingBreakSessions(): Promise<number> {
  if (DEV_SKIP_AUTH) return 0;

  const { data, error } = await supabase.auth.getSession();
  const userId = data.session?.user.id;

  if (error || !userId) return 0;

  rememberUser(userId);

  const existing = activeUploads.get(userId);
  if (existing) return existing;

  const upload = uploadPending(userId);
  activeUploads.set(userId, upload);

  try {
    return await upload;
  } finally {
    activeUploads.delete(userId);
  }
}