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

      if (error) break;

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