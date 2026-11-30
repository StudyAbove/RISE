import { loadAnalyticsDisabled } from '../features/settings/services/analyticsPreferenceService';
import { DEV_SKIP_AUTH } from '../lib/devFlags';
import { supabase } from '../lib/supabase';

/** Sessions shorter than this aren't recorded, e.g. opening and backing out (#49). */
export const MIN_RECORDED_SECONDS = 60;

export type StudySessionInput = {
  /** The assignment the session was started from. */
  assignmentId: string;
  startedAt: Date;
  endedAt: Date;
  /** Time actually spent focusing, without pauses or breaks. */
  focusedSeconds: number;
};

/**
 * Saves a finished focus session (#49). Returns false when it's too short to
 * record or the student turned Analytics off. Supabase fills in the student,
 * and row-level security only allows their own assignments.
 */
export async function recordStudySession(session: StudySessionInput): Promise<boolean> {
  const focusedSeconds = Math.floor(session.focusedSeconds);

  // With the dev login skip on, no one is signed in to save it for.
  if (
    DEV_SKIP_AUTH ||
    !(focusedSeconds >= MIN_RECORDED_SECONDS) ||
    (await loadAnalyticsDisabled())
  ) {
    return false;
  }

  const { error } = await supabase.from('study_sessions').insert({
    assignment_id: session.assignmentId,
    started_at: session.startedAt.toISOString(),
    ended_at: session.endedAt.toISOString(),
    focused_seconds: focusedSeconds,
  });

  if (error) {
    throw error;
  }

  return true;
}

/** Total recorded study time for one assignment, in seconds. */
export async function getStudySecondsForAssignment(assignmentId: string): Promise<number> {
  if (DEV_SKIP_AUTH) {
    return 0;
  }

  const { data, error } = await supabase
    .from('study_sessions')
    .select('focused_seconds')
    .eq('assignment_id', assignmentId);

  if (error) {
    throw error;
  }

  return sumFocusedSeconds(data);
}

/**
 * Total recorded study time, in seconds: every session, or only those started
 * on or after `since` (e.g. this week).
 */
export async function getTotalStudySeconds(since?: Date): Promise<number> {
  if (DEV_SKIP_AUTH) {
    return 0;
  }

  const query = supabase.from('study_sessions').select('focused_seconds');
  const { data, error } = await (since ? query.gte('started_at', since.toISOString()) : query);

  if (error) {
    throw error;
  }

  return sumFocusedSeconds(data);
}

function sumFocusedSeconds(rows: { focused_seconds: number }[] | null): number {
  return (rows ?? []).reduce((total, row) => total + row.focused_seconds, 0);
}

/** A recorded session with the class it was for, for Analytics (#29). */
export type StudySessionRecord = {
  startedAt: Date;
  focusedSeconds: number;
  /** Missing when the assignment was deleted or has no class. */
  course: { id: string; code: string | null; name: string; color: string | null } | null;
};

type StudySessionRow = {
  started_at: string;
  focused_seconds: number;
  assignments: {
    course_id: string | null;
    courses: { name: string; code: string | null; color: string | null } | null;
  } | null;
};

// Read up to 1,000 sessions in each request, Supabase's limit.
const SESSIONS_PAGE_SIZE = 1000;

/**
 * Every recorded session, oldest first, each with its assignment's class
 * (#29). Analytics totals them by week, month and class on the device.
 */
export async function fetchStudySessions(): Promise<StudySessionRecord[]> {
  if (DEV_SKIP_AUTH) {
    return [];
  }

  const rows: StudySessionRow[] = [];

  while (true) {
    const { data, error } = await supabase
      .from('study_sessions')
      .select('started_at, focused_seconds, assignments(course_id, courses(name, code, color))')
      .order('started_at', { ascending: true })
      .order('id', { ascending: true })
      .range(rows.length, rows.length + SESSIONS_PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    const batch = (data ?? []) as unknown as StudySessionRow[];
    rows.push(...batch);

    if (batch.length < SESSIONS_PAGE_SIZE) break;
  }

  return rows.map((row) => {
    const courseId = row.assignments?.course_id;
    const course = row.assignments?.courses;

    return {
      startedAt: new Date(row.started_at),
      focusedSeconds: row.focused_seconds,
      course:
        courseId && course
          ? { id: courseId, code: course.code, name: course.name, color: course.color }
          : null,
    };
  });
}
