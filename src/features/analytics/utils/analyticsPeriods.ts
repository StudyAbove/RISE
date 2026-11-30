import {
  differenceInCalendarDays,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns';

import type { StudySessionRecord } from '../../../repositories/studySessionsRepository';
import { statusColors } from '../../../theme/colors';
import { getCourseColor } from '../../../theme/courseColors';
import { formatStudyTime } from '../../studySessions/utils/studyTime';

/** The Week / Month / Total switch at the top of Analytics (#29). */
export type AnalyticsPeriod = 'week' | 'month' | 'total';

export const ANALYTICS_PERIODS: { key: AnalyticsPeriod; label: string }[] = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'total', label: 'Total' },
];

export type Range = { start: Date; end: Date };

export type PeriodRange = {
  /** Missing for Total, which counts everything. */
  current: Range | null;
  /**
   * The same stretch of the period before, so a week in progress is compared
   * with last week up to the same day and time, not all of last week.
   */
  previous: Range | null;
  /** Under the switch, e.g. "Nov 9 – Nov 15" or "November 2026". */
  label: string;
  /** For comparisons, e.g. "last week". */
  previousName: string | null;
};

/** Weeks start on Monday, like the rest of RISE. */
export function getPeriodRange(period: AnalyticsPeriod, now: Date): PeriodRange {
  if (period === 'week') {
    const start = startOfWeek(now, { weekStartsOn: 1 });
    const end = endOfWeek(now, { weekStartsOn: 1 });
    return {
      current: { start, end: now },
      previous: { start: subWeeks(start, 1), end: subWeeks(now, 1) },
      label: `${format(start, 'MMM d')} – ${format(end, 'MMM d')}`,
      previousName: 'last week',
    };
  }

  if (period === 'month') {
    const start = startOfMonth(now);
    return {
      current: { start, end: now },
      previous: { start: subMonths(start, 1), end: subMonths(now, 1) },
      label: format(now, 'MMMM yyyy'),
      previousName: 'last month',
    };
  }

  return { current: null, previous: null, label: 'All time', previousName: null };
}

export function isInRange(date: Date, range: Range | null): boolean {
  return range === null || (date >= range.start && date <= range.end);
}

export type Change = {
  direction: 'up' | 'down' | 'same';
  /** e.g. "+2 from last week", "+18% from last week", "Same as last week". */
  text: string;
};

export type ClassTime = {
  /** The class's id, or "other" for time not tied to a class. */
  key: string;
  label: string;
  color: string;
  seconds: number;
};

export type AnalyticsSummary = {
  completedCount: number;
  /** Missing for Total, which has nothing to compare with. */
  completedChange: Change | null;
  /**
   * Study time per day: over the days so far this week or month, or since
   * the first session for Total.
   */
  averageStudySeconds: number;
  averageStudyChange: Change | null;
  /** Most time first, with time not tied to a class last. */
  timeByClass: ClassTime[];
};

export function describeChange(
  difference: number,
  previousName: string,
  formatDifference: (absolute: number) => string,
): Change {
  if (difference === 0) {
    return { direction: 'same', text: `Same as ${previousName}` };
  }

  const sign = difference > 0 ? '+' : '−';
  return {
    direction: difference > 0 ? 'up' : 'down',
    text: `${sign}${formatDifference(Math.abs(difference))} from ${previousName}`,
  };
}

export function compareDurations(current: number, previous: number, previousName: string): Change {
  // A percentage needs something to compare with, so the first week with
  // study time shows how much was added instead.
  if (previous === 0) {
    return describeChange(current, previousName, formatStudyTime);
  }

  const percent = Math.round(((current - previous) / previous) * 100);
  return describeChange(percent, previousName, (absolute) => `${absolute}%`);
}

/** What Analytics shows for the chosen period (#29). */
export function summarizeAnalytics(
  period: AnalyticsPeriod,
  now: Date,
  sessions: StudySessionRecord[],
  completionDates: Date[],
): AnalyticsSummary {
  const { current, previous, previousName } = getPeriodRange(period, now);

  const countCompleted = (range: Range | null) =>
    completionDates.filter((date) => isInRange(date, range)).length;
  const sumStudySeconds = (range: Range | null) =>
    sessions
      .filter((session) => isInRange(session.startedAt, range))
      .reduce((total, session) => total + session.focusedSeconds, 0);

  // Days so far in a range, counting today, so a week in progress isn't
  // averaged over days that haven't happened yet.
  const averageStudySeconds = (range: Range | null) => {
    const start = range?.start ?? sessions[0]?.startedAt;
    if (!start) return 0;
    const days = differenceInCalendarDays(range?.end ?? now, start) + 1;
    return sumStudySeconds(range) / Math.max(1, days);
  };

  const completedCount = countCompleted(current);
  const currentAverage = averageStudySeconds(current);

  const byClass = new Map<string, ClassTime>();
  for (const session of sessions) {
    if (!isInRange(session.startedAt, current)) continue;

    const key = session.course?.id ?? 'other';
    const entry = byClass.get(key) ?? {
      key,
      label: session.course ? session.course.code || session.course.name : 'Other',
      color: session.course ? getCourseColor(session.course.color).color : statusColors.progressTrack,
      seconds: 0,
    };
    entry.seconds += session.focusedSeconds;
    byClass.set(key, entry);
  }

  const timeByClass = [...byClass.values()].sort((a, b) => {
    if (a.key === 'other') return 1;
    if (b.key === 'other') return -1;
    return b.seconds - a.seconds;
  });

  if (!previous || !previousName) {
    return {
      completedCount,
      completedChange: null,
      averageStudySeconds: currentAverage,
      averageStudyChange: null,
      timeByClass,
    };
  }

  return {
    completedCount,
    completedChange: describeChange(
      completedCount - countCompleted(previous),
      previousName,
      String,
    ),
    averageStudySeconds: currentAverage,
    averageStudyChange: compareDurations(
      Math.floor(currentAverage / 60) * 60,
      Math.floor(averageStudySeconds(previous) / 60) * 60,
      previousName,
    ),
    timeByClass,
  };
}
