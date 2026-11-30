import { DEV_SKIP_AUTH } from '../lib/devFlags';
import { supabase } from '../lib/supabase';

/** Breaks shorter than this aren't recorded, e.g. opening and backing out (#29). */
export const MIN_RECORDED_BREAK_SECONDS = 30;

/** Take a Break's options, plus "Take a breath" from the help menu. */
export const BREAK_KINDS = ['breathing', 'walk', 'stretch', 'hydrate'] as const;

export type BreakKind = (typeof BREAK_KINDS)[number];

export function isBreakKind(value: string): value is BreakKind {
  return (BREAK_KINDS as readonly string[]).includes(value);
}

export type BreakSessionInput = {
  breakType: BreakKind;
  startedAt: Date;
  endedAt: Date;
  durationSeconds: number;
};

export type BreakSessionRecord = {
  breakType: BreakKind;
  startedAt: Date;
  durationSeconds: number;
};

/**
 * Saves a finished break (#29). Returns false when it's too short to record.
 * Supabase fills in the student.
 */
export async function recordBreakSession(session: BreakSessionInput): Promise<boolean> {
  const durationSeconds = Math.floor(session.durationSeconds);

  // With the dev login skip on, no one is signed in to save it for.
  if (DEV_SKIP_AUTH || !(durationSeconds >= MIN_RECORDED_BREAK_SECONDS)) {
    return false;
  }

  const { error } = await supabase.from('break_sessions').insert({
    break_type: session.breakType,
    started_at: session.startedAt.toISOString(),
    ended_at: session.endedAt.toISOString(),
    // A day at most, matching the database.
    duration_seconds: Math.min(durationSeconds, 86400),
  });

  if (error) {
    throw error;
  }

  return true;
}

// Read up to 1,000 breaks in each request, Supabase's limit.
const PAGE_SIZE = 1000;

type BreakSessionRow = { break_type: BreakKind; started_at: string; duration_seconds: number };

/** Every recorded break, oldest first, for the Break tracker (#29). */
export async function fetchBreakSessions(): Promise<BreakSessionRecord[]> {
  if (DEV_SKIP_AUTH) {
    return [];
  }

  const rows: BreakSessionRow[] = [];

  while (true) {
    const { data, error } = await supabase
      .from('break_sessions')
      .select('break_type, started_at, duration_seconds')
      .order('started_at', { ascending: true })
      .order('id', { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    const batch = (data ?? []) as BreakSessionRow[];
    rows.push(...batch);

    if (batch.length < PAGE_SIZE) break;
  }

  return rows.map((row) => ({
    breakType: row.break_type,
    startedAt: new Date(row.started_at),
    durationSeconds: row.duration_seconds,
  }));
}
