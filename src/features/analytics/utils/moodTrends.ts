import { MOODS, type Mood, type MoodCheckIn } from '../../../repositories/moodCheckInsRepository';
import { isInRange, type AnalyticsPeriod } from './analyticsPeriods';
import { getPeriodBuckets } from './periodBuckets';

export type MoodPoint = {
  /** Under the large chart, e.g. "Mon". */
  label: string;
  /** Under the small chart on the overview, e.g. "M". */
  shortLabel: string;
  name: string;
  /** Average from 0 (Low) to 3 (Fantastic), or null with no check-ins. */
  value: number | null;
};

/** The mood closest to an average, e.g. 1.6 → "good". */
export function nearestMood(value: number): Mood {
  return MOODS[Math.round(value)];
}

/**
 * Mood trends for the chosen period (#29): each day of the week, week of the
 * month, or month for Total, averaged from that stretch's check-ins.
 */
export function summarizeMood(
  period: AnalyticsPeriod,
  now: Date,
  checkIns: MoodCheckIn[],
): MoodPoint[] {
  return getPeriodBuckets(period, now, checkIns[0]?.checkedInAt ?? null).map((bucket) => {
    const scores = checkIns
      .filter((checkIn) => isInRange(checkIn.checkedInAt, bucket))
      .map((checkIn) => MOODS.indexOf(checkIn.mood));

    return {
      label: bucket.label,
      shortLabel: bucket.shortLabel,
      name: bucket.name,
      value: scores.length === 0 ? null : scores.reduce((a, b) => a + b, 0) / scores.length,
    };
  });
}
