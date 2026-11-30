import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isBefore,
  max,
  min,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';

import type { AnalyticsPeriod } from './analyticsPeriods';

/** One bar or point on an Analytics chart: a day, a week or a month. */
export type PeriodBucket = {
  start: Date;
  end: Date;
  /** Under the chart, e.g. "Mon", "Nov 9" or "Nov". */
  label: string;
  /** Narrower, for the mood chart, e.g. "M". */
  shortLabel: string;
  /** In sentences, e.g. "Thursday", "Nov 9 – Nov 15" or "November 2026". */
  name: string;
};

/** Total shows at most the last year, one month at a time. */
const MAX_MONTHS = 12;

/**
 * The days of this week, the weeks of this month (from Monday, kept inside
 * the month), or the months since `earliest` for Total (#29).
 */
export function getPeriodBuckets(
  period: AnalyticsPeriod,
  now: Date,
  earliest: Date | null = null,
): PeriodBucket[] {
  if (period === 'week') {
    const monday = startOfWeek(now, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, index) => {
      const start = addDays(monday, index);
      return {
        start,
        end: endOfDay(start),
        label: format(start, 'EEE'),
        shortLabel: format(start, 'EEEEE'),
        name: format(start, 'EEEE'),
      };
    });
  }

  if (period === 'month') {
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);
    const buckets: PeriodBucket[] = [];

    for (
      let weekStart = startOfWeek(monthStart, { weekStartsOn: 1 });
      !isBefore(monthEnd, weekStart);
      weekStart = addWeeks(weekStart, 1)
    ) {
      const start = max([weekStart, monthStart]);
      const end = min([endOfWeek(weekStart, { weekStartsOn: 1 }), monthEnd]);
      buckets.push({
        start,
        end,
        label: format(start, 'MMM d'),
        shortLabel: format(start, 'MMM d'),
        name: `${format(start, 'MMM d')} – ${format(end, 'MMM d')}`,
      });
    }

    return buckets;
  }

  const lastMonth = startOfMonth(now);
  const firstMonth = max([
    startOfMonth(earliest ?? now),
    subMonths(lastMonth, MAX_MONTHS - 1),
  ]);
  const buckets: PeriodBucket[] = [];

  for (let start = firstMonth; !isBefore(lastMonth, start); start = addMonths(start, 1)) {
    buckets.push({
      start,
      end: endOfMonth(start),
      label: format(start, 'MMM'),
      shortLabel: format(start, 'MMM'),
      name: format(start, 'MMMM yyyy'),
    });
  }

  return buckets;
}
