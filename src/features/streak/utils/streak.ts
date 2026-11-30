import { addDays, isSameDay, startOfDay, startOfWeek } from 'date-fns';

import type { Assignment } from '../../../repositories/assignmentsRepository';
import type { PausedPeriod } from '../services/streakTrackingService';

/**
 * Streak rules (#13), used by the Streak page (#7):
 * - Each day you turn in at least one assignment on time adds a day.
 * - Missing an assignment (its due time passes and it isn't done, or it was
 *   done late) breaks the streak.
 * - A day with nothing turned in and nothing missed doesn't add a day or
 *   break the streak.
 * - Work that can't be turned in online (on paper, in class) doesn't count
 *   either way, since Canvas has no submission time for it (#175).
 * - While streak tracking is turned off (#15), nothing counts either way, so
 *   the streak picks up where it left off.
 */

export type StreakDay = {
  date: Date;
  submittedOnTime: boolean;
};

/** An assignment turned in on time during the current streak (#10). */
export type StreakAssignment = {
  assignment: Assignment;
  completedAt: Date;
};

export type StreakSummary = {
  current: number;
  longest: number;
  /**
   * How long the most recent streak was when a miss ended it, or 0 if no
   * streak has ended yet (#11).
   */
  lastBrokenStreak: number;
  /** Weeks (Monday to Sunday) with at least one on-time submission. */
  totalWeeks: number;
  /** Monday to Sunday of the current week. */
  week: StreakDay[];
  /** What kept the current streak going, newest first. Empty with no streak. */
  currentAssignments: StreakAssignment[];
};

type StreakEvent = { type: 'submitted' | 'missed'; time: Date; assignment: Assignment };

// Canvas submission types that mean the work isn't turned in on Canvas.
const OFFLINE_SUBMISSION_TYPES = new Set(['on_paper', 'none', 'not_graded']);

/** True when every way to turn the work in is offline. Unknown types count as online. */
function isTurnedInOffline(submissionTypes: string[] | null | undefined) {
  return (
    !!submissionTypes &&
    submissionTypes.length > 0 &&
    submissionTypes.every((type) => OFFLINE_SUBMISSION_TYPES.has(type))
  );
}

function isOnTime(completedAt: Date, dueAt: Date) {
  return completedAt.getTime() <= dueAt.getTime();
}

/** Every on-time submission and every missed due date, in time order. */
function getStreakEvents(assignments: Assignment[], now: Date): StreakEvent[] {
  const events: StreakEvent[] = [];

  for (const assignment of assignments) {
    const { completed, completedAt, dueAt, source, submissionTypes } = assignment;

    // Without a due date there's no "on time", so it doesn't affect the streak.
    if (!dueAt || isTurnedInOffline(submissionTypes)) continue;

    if (completed && completedAt) {
      events.push(
        isOnTime(completedAt, dueAt)
          ? { type: 'submitted', time: completedAt, assignment }
          : { type: 'missed', time: dueAt, assignment },
      );
    } else if (!completed && source !== 'rise' && dueAt.getTime() < now.getTime()) {
      // RISE has no way to mark its own assignments done yet, so they can't
      // count as missed; only Canvas reports what was turned in.
      events.push({ type: 'missed', time: dueAt, assignment });
    }
    // Completed with no recorded date: we can't tell if it was on time.
  }

  return events.sort((a, b) => a.time.getTime() - b.time.getTime());
}

/** True when `time` falls in a period streak tracking was off. */
function isPaused(time: Date, pausedPeriods: PausedPeriod[], now: Date) {
  return pausedPeriods.some(
    ({ start, end }) =>
      time.getTime() >= start.getTime() && time.getTime() <= (end ?? now).getTime(),
  );
}

/**
 * Every assignment turned in on time, oldest first, using the same rules as
 * the streak. Badges (#9) count these.
 */
export function getOnTimeSubmissions(assignments: Assignment[], now: Date): StreakAssignment[] {
  return getStreakEvents(assignments, now)
    .filter((event) => event.type === 'submitted')
    .map(({ assignment, time }) => ({ assignment, completedAt: time }));
}

export function calculateStreak(
  assignments: Assignment[],
  now: Date,
  pausedPeriods: PausedPeriod[] = [],
): StreakSummary {
  const events = getStreakEvents(assignments, now).filter(
    (event) => !isPaused(event.time, pausedPeriods, now),
  );

  let current = 0;
  let longest = 0;
  let lastBrokenStreak = 0;
  // The last day counted toward the current streak, so a day only counts once.
  let lastCountedDay: Date | null = null;
  // Every on-time submission since the streak last broke, oldest first.
  let currentAssignments: StreakAssignment[] = [];

  for (const event of events) {
    if (event.type === 'missed') {
      // Only a streak that was going counts as ended; a second miss in a row
      // keeps the one before it.
      if (current > 0) lastBrokenStreak = current;
      current = 0;
      lastCountedDay = null;
      currentAssignments = [];
      continue;
    }

    currentAssignments.push({ assignment: event.assignment, completedAt: event.time });

    if (!lastCountedDay || !isSameDay(lastCountedDay, event.time)) {
      current += 1;
      lastCountedDay = event.time;
      longest = Math.max(longest, current);
    }
  }

  const monday = startOfWeek(now, { weekStartsOn: 1 });
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = startOfDay(addDays(monday, index));
    return {
      date,
      submittedOnTime: events.some(
        (event) => event.type === 'submitted' && isSameDay(event.time, date),
      ),
    };
  });

  const weeksWithSubmissions = new Set(
    events
      .filter((event) => event.type === 'submitted')
      .map((event) => startOfWeek(event.time, { weekStartsOn: 1 }).getTime()),
  );

  return {
    current,
    longest,
    lastBrokenStreak,
    totalWeeks: weeksWithSubmissions.size,
    week,
    currentAssignments: currentAssignments.reverse(),
  };
}
