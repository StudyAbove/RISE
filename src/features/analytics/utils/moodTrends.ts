import { eachDayOfInterval, endOfDay, endOfMonth, format, startOfMonth } from 'date-fns';

import {
  getCheckIns,
  type Mood,
  type MoodCheckIn,
  type MoodRatings,
} from '../../../repositories/moodCheckInsRepository';
import { isInRange, type AnalyticsPeriod } from './analyticsPeriods';
import { getPeriodBuckets, type PeriodBucket } from './periodBuckets';

/** The lowest and highest mood scores (#29). */
export const MOOD_SCORE_MIN = 1;
export const MOOD_SCORE_MAX = 10;

// Feeling more of these lowers the score; more of the others raises it.
const NEGATIVE_MOODS: readonly Mood[] = ['stressed', 'tired', 'anxious'];

/**
 * One day's check-in as a single score from 1 to 10 (#29). Each rating from
 * Home's check-in (1 to 5) is turned so 5 is always good: stressed, tired and
 * anxious count backward, focused and motivated forward. Their average is
 * then stretched from 1–5 to 1–10. So 1 means 5 for stressed, tired and
 * anxious and 1 for focused and motivated; 10 means the opposite. Moods the
 * student skipped are left out. null with no ratings.
 */
export function scoreCheckIn(ratings: MoodRatings): number | null {
  const scores = Object.entries(ratings)
    .filter((entry): entry is [Mood, number] => typeof entry[1] === 'number')
    .map(([mood, rating]) => (NEGATIVE_MOODS.includes(mood) ? 6 - rating : rating));

  if (scores.length === 0) return null;

  const average = scores.reduce((total, score) => total + score, 0) / scores.length;
  return MOOD_SCORE_MIN + ((average - 1) / 4) * (MOOD_SCORE_MAX - MOOD_SCORE_MIN);
}

/** Every check-in from the first through today, for Mood trends (#29). */
export function fetchAllMoodCheckIns(): Promise<MoodCheckIn[]> {
  return getCheckIns(null, new Date());
}

export type MoodPoint = {
  /** Under the large chart, e.g. "Mon". Empty for days between labels. */
  label: string;
  /** Under the small chart on the overview, e.g. "M". */
  shortLabel: string;
  name: string;
  /** Score from 1 to 10, or null with no check-in. */
  value: number | null;
};

/** A day of the month, labeled once a week (1, 8, 15…) so the labels fit. */
function monthDayBuckets(now: Date): PeriodBucket[] {
  return eachDayOfInterval({ start: startOfMonth(now), end: endOfMonth(now) }).map((day) => {
    const label = (day.getDate() - 1) % 7 === 0 ? format(day, 'MMM d') : '';
    return {
      start: day,
      end: endOfDay(day),
      label,
      shortLabel: label === '' ? '' : format(day, 'd'),
      name: format(day, 'MMMM d'),
    };
  });
}

/**
 * Mood trends for the chosen period (#29): one dot for each day's check-in
 * this week or month. Total has one dot per month, the average of its days.
 */
export function summarizeMood(
  period: AnalyticsPeriod,
  now: Date,
  checkIns: MoodCheckIn[],
): MoodPoint[] {
  const scored = checkIns
    .map((checkIn) => ({ day: checkIn.day, score: scoreCheckIn(checkIn.ratings) }))
    .filter((entry): entry is { day: Date; score: number } => entry.score !== null);

  const buckets =
    period === 'month'
      ? monthDayBuckets(now)
      : getPeriodBuckets(period, now, scored[0]?.day ?? null);

  return buckets.map((bucket) => {
    const scores = scored.filter((entry) => isInRange(entry.day, bucket)).map((entry) => entry.score);

    return {
      label: bucket.label,
      shortLabel: bucket.shortLabel,
      name: bucket.name,
      value: scores.length === 0 ? null : scores.reduce((a, b) => a + b, 0) / scores.length,
    };
  });
}
