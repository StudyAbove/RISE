import { eachDayOfInterval, endOfDay, endOfMonth, format, startOfMonth } from 'date-fns';

import {
  getCheckIns,
  type Mood,
  type MoodCheckIn,
  type MoodRatings,
} from '../../../repositories/moodCheckInsRepository';
import { isInRange, type AnalyticsPeriod } from './analyticsPeriods';
import { getPeriodBuckets, type PeriodBucket } from './periodBuckets';

/** The lowest and highest ratings on Home's check-in sliders (#29). */
export const MOOD_SCORE_MIN = 1;
export const MOOD_SCORE_MAX = 5;

/** Averaged for the red line on Mood trends. */
export const NEGATIVE_MOODS: readonly Mood[] = ['stressed', 'tired', 'anxious'];
/** Averaged for the yellow line on Mood trends. */
export const POSITIVE_MOODS: readonly Mood[] = ['focused', 'motivated'];

function average(values: number[]): number | null {
  return values.length === 0
    ? null
    : values.reduce((total, value) => total + value, 0) / values.length;
}

/**
 * The average of a check-in's ratings (1 to 5) for the given moods. Moods the
 * student skipped are left out. null if they rated none of them.
 */
export function averageRatings(ratings: MoodRatings, moods: readonly Mood[]): number | null {
  return average(
    moods
      .map((mood) => ratings[mood])
      .filter((rating): rating is number => typeof rating === 'number'),
  );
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
  /** Average of stressed, tired and anxious, 1 to 5, or null with no ratings for them. */
  negative: number | null;
  /** Average of focused and motivated, 1 to 5, or null with no ratings for them. */
  positive: number | null;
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
 * Mood trends for the chosen period (#29): for each day this week or month,
 * the average of stressed, tired and anxious (red line) and of focused and
 * motivated (yellow line). Total has one point per month, the average of its
 * days.
 */
export function summarizeMood(
  period: AnalyticsPeriod,
  now: Date,
  checkIns: MoodCheckIn[],
): MoodPoint[] {
  const scored = checkIns
    .map((checkIn) => ({
      day: checkIn.day,
      negative: averageRatings(checkIn.ratings, NEGATIVE_MOODS),
      positive: averageRatings(checkIn.ratings, POSITIVE_MOODS),
    }))
    .filter((entry) => entry.negative !== null || entry.positive !== null);

  const buckets =
    period === 'month'
      ? monthDayBuckets(now)
      : getPeriodBuckets(period, now, scored[0]?.day ?? null);

  return buckets.map((bucket) => {
    const inBucket = scored.filter((entry) => isInRange(entry.day, bucket));
    const values = (key: 'negative' | 'positive') =>
      inBucket.map((entry) => entry[key]).filter((value): value is number => value !== null);

    return {
      label: bucket.label,
      shortLabel: bucket.shortLabel,
      name: bucket.name,
      negative: average(values('negative')),
      positive: average(values('positive')),
    };
  });
}
