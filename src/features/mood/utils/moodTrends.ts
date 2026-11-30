import {
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isSameWeek,
  max,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import {
  MOODS,
  type Mood,
  type MoodCheckIn,
  type MoodRatings,
} from '../../../repositories/moodCheckInsRepository';

/** The Week / Month / All Time switch on the Mood screen (#52). */
export type MoodRange = 'week' | 'month' | 'allTime';

/**
 * The two lines on the mood chart, each the plain 1–5 average of its moods:
 * how ready the student is for schoolwork, and how much strain they're under.
 */
export const MOOD_LINES = {
  readiness: { label: 'Academic readiness', moods: ['focused', 'motivated'] },
  strain: { label: 'Emotional strain', moods: ['stressed', 'tired', 'anxious'] },
} as const satisfies Record<string, { label: string; moods: readonly Mood[] }>;

export type MoodLine = keyof typeof MOOD_LINES;

export const MOOD_LINE_KEYS = Object.keys(MOOD_LINES) as MoodLine[];

/**
 * One point on the mood trend chart. A line's score is null when none of its
 * moods were set in that time.
 */
export interface MoodTrendPoint {
  /** First day the point covers, e.g. the Monday of a week. */
  start: Date;
  /** Short label under the chart, e.g. "Mon", "Nov 9", "Nov". */
  label: string;
  /** From 1 (low) to 5 (high). */
  readiness: number | null;
  /** From 1 (low) to 5 (high). */
  strain: number | null;
}

export interface MoodTrend {
  points: MoodTrendPoint[];
  /** Each emotion's average over the range, to one decimal. Unset moods are left out. */
  averages: MoodRatings;
  /** How many check-ins the range has. */
  checkInCount: number;
}

// Weeks start on Monday, like the rest of the app.
const WEEK = { weekStartsOn: 1 } as const;

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function roundToTenth(value: number) {
  return Math.round(value * 10) / 10;
}

/**
 * A check-in's score for one line, from 1 to 5: the average of that line's
 * moods the student set. Null when they set none of them.
 */
export function getLineScore(ratings: MoodRatings, line: MoodLine): number | null {
  const moods: readonly Mood[] = MOOD_LINES[line].moods;

  return average(moods.flatMap((mood) => (ratings[mood] === undefined ? [] : [ratings[mood]])));
}

/** First day to load for a range, or null for All Time (from the first check-in). */
export function getRangeStart(range: MoodRange, now: Date): Date | null {
  if (range === 'week') return startOfWeek(now, WEEK);
  if (range === 'month') return startOfMonth(now);
  return null;
}

/** Each line's average over the check-ins that fall inside a point. */
function scoresFor(checkIns: MoodCheckIn[]) {
  const lineAverage = (line: MoodLine) =>
    average(
      checkIns.flatMap(({ ratings }) => {
        const score = getLineScore(ratings, line);
        return score === null ? [] : [score];
      }),
    );

  return { readiness: lineAverage('readiness'), strain: lineAverage('strain') };
}

/** Week: one point a day, Monday to Sunday. */
function weekPoints(checkIns: MoodCheckIn[], now: Date): MoodTrendPoint[] {
  const days = eachDayOfInterval({ start: startOfWeek(now, WEEK), end: endOfWeek(now, WEEK) });

  return days.map((day) => ({
    start: day,
    label: format(day, 'EEE'),
    ...scoresFor(checkIns.filter((checkIn) => isSameDay(checkIn.day, day))),
  }));
}

/** Month: one point a week, averaging that week's days in this month. */
function monthPoints(checkIns: MoodCheckIn[], now: Date): MoodTrendPoint[] {
  const monthStart = startOfMonth(now);
  const weeks = eachWeekOfInterval({ start: monthStart, end: endOfMonth(now) }, WEEK);

  return weeks.map((weekStart) => {
    // The first week can start in the month before.
    const start = max([weekStart, monthStart]);

    return {
      start,
      label: format(start, 'MMM d'),
      ...scoresFor(
        checkIns.filter(
          ({ day }) => isSameMonth(day, now) && isSameWeek(day, weekStart, WEEK),
        ),
      ),
    };
  });
}

/** All Time: one point a month, from the first check-in to now. */
function allTimePoints(checkIns: MoodCheckIn[], now: Date): MoodTrendPoint[] {
  if (checkIns.length === 0) return [];

  const first = checkIns.reduce(
    (earliest, { day }) => (day < earliest ? day : earliest),
    checkIns[0].day,
  );
  const months = eachMonthOfInterval({ start: first, end: now });
  // Once it covers more than one year, the year tells the months apart.
  const labelFormat = first.getFullYear() === now.getFullYear() ? 'MMM' : "MMM ''yy";

  return months.map((month) => ({
    start: month,
    label: format(month, labelFormat),
    ...scoresFor(checkIns.filter(({ day }) => isSameMonth(day, month))),
  }));
}

/** Each emotion's average over the check-ins, leaving out moods never set. */
export function getMoodAverages(checkIns: MoodCheckIn[]): MoodRatings {
  const averages: MoodRatings = {};

  for (const mood of MOODS) {
    const value = average(
      checkIns.flatMap(({ ratings }) => (ratings[mood] === undefined ? [] : [ratings[mood]])),
    );
    if (value !== null) averages[mood] = roundToTenth(value);
  }

  return averages;
}

/**
 * The mood trend for the Mood screen (#52): points for the chart and each
 * emotion's average. `checkIns` should already be limited to the range
 * (see getRangeStart); anything outside it is ignored.
 */
export function getMoodTrend(checkIns: MoodCheckIn[], range: MoodRange, now: Date): MoodTrend {
  const start = getRangeStart(range, now);
  const inRange = checkIns.filter(
    ({ day }) => day <= now && (start === null || day >= start),
  );

  const points =
    range === 'week'
      ? weekPoints(inRange, now)
      : range === 'month'
        ? monthPoints(inRange, now)
        : allTimePoints(inRange, now);

  return {
    points,
    averages: getMoodAverages(inRange),
    checkInCount: inRange.length,
  };
}

/** The levels on the side of the mood chart, bottom to top: an even 1–5 scale. */
export const MOOD_LEVELS = [
  { label: 'Low', score: 1 },
  { label: 'Mid', score: 3 },
  { label: 'High', score: 5 },
] as const;

export type MoodLevel = (typeof MOOD_LEVELS)[number]['label'];

/** How high a score sits on the chart, from 0 (Low) to 1 (High). */
export function getChartHeight(score: number): number {
  return (Math.min(5, Math.max(1, score)) - 1) / 4;
}

/** The nearest level to a score, to describe it in words. */
export function getMoodLevel(score: number): MoodLevel {
  let nearest: MoodLevel = MOOD_LEVELS[0].label;
  let nearestDistance = Infinity;

  for (const level of MOOD_LEVELS) {
    const distance = Math.abs(score - level.score);
    // On a tie, the higher level wins, so 4 is High.
    if (distance <= nearestDistance) {
      nearest = level.label;
      nearestDistance = distance;
    }
  }

  return nearest;
}
