import { format } from 'date-fns';

import type { BreakSession } from '../../../repositories/breakSessionsRepository';
import type { MoodCheckIn } from '../../../repositories/moodCheckInsRepository';

export type BreakMoodCorrelation =
  | {
      status: 'unavailable';
      days: number;
      message: string;
    }
  | {
      status: 'ready';
      days: number;
      coefficient: number;
      flag: 'Low' | 'Medium' | 'Warning';
      message: string;
    };

const MIN_DAYS = 7;

/**
 * Descriptive Pearson association between daily break minutes and stress.
 * Only dates with an actual stress rating are included.
 * A checked-in day without a recorded break contributes zero break minutes.
 */
export function getBreakMoodCorrelation(
  sessions: Pick<BreakSession, 'startedAt' | 'durationSeconds'>[],
  checkIns: MoodCheckIn[],
  now = new Date(),
): BreakMoodCorrelation {
  const today = format(now, 'yyyy-MM-dd');
  const minutesByDay = new Map<string, number>();

  for (const session of sessions) {
    const started = new Date(session.startedAt);

    if (
      !Number.isFinite(started.getTime()) ||
      started.getTime() > now.getTime() ||
      !Number.isFinite(session.durationSeconds) ||
      session.durationSeconds <= 0
    ) {
      continue;
    }

    const day = format(started, 'yyyy-MM-dd');
    minutesByDay.set(
      day,
      (minutesByDay.get(day) ?? 0) + session.durationSeconds / 60,
    );
  }

  // One observation per local calendar date.
  const stressByDay = new Map<string, number>();

  for (const checkIn of checkIns) {
    const stress = checkIn.ratings.stressed;

    if (
      !Number.isFinite(checkIn.day.getTime()) ||
      stress === undefined ||
      !Number.isInteger(stress) ||
      stress < 1 ||
      stress > 5
    ) {
      continue;
    }

    const day = format(checkIn.day, 'yyyy-MM-dd');
    if (day <= today) stressByDay.set(day, stress);
  }

  const pairs = Array.from(stressByDay, ([day, stress]) => ({
    minutes: minutesByDay.get(day) ?? 0,
    stress,
  }));
  const days = pairs.length;

  if (days < MIN_DAYS) {
    return {
      status: 'unavailable',
      days,
      message:
        'Check in with a stress rating on at least 7 days to see a break pattern.',
    };
  }

  const meanMinutes =
    pairs.reduce((sum, pair) => sum + pair.minutes, 0) / days;
  const meanStress =
    pairs.reduce((sum, pair) => sum + pair.stress, 0) / days;

  let covariance = 0;
  let minutesVariance = 0;
  let stressVariance = 0;

  for (const pair of pairs) {
    const minutesDifference = pair.minutes - meanMinutes;
    const stressDifference = pair.stress - meanStress;

    covariance += minutesDifference * stressDifference;
    minutesVariance += minutesDifference ** 2;
    stressVariance += stressDifference ** 2;
  }

  if (minutesVariance === 0 || stressVariance === 0) {
    return {
      status: 'unavailable',
      days,
      message:
        'More variation in recorded break time and stress ratings is needed to identify a pattern.',
    };
  }

  const coefficient = Math.max(
    -1,
    Math.min(
      1,
      covariance / Math.sqrt(minutesVariance * stressVariance),
    ),
  );

  const flag =
    coefficient >= 0.6
      ? 'Warning'
      : coefficient >= 0.3
        ? 'Medium'
        : 'Low';

  const message =
    coefficient >= 0.6
      ? 'Days with more recorded break time tend to have higher stress ratings.'
      : coefficient >= 0.3
        ? 'There is a moderate link between more recorded break time and higher stress ratings.'
        : coefficient <= -0.3
          ? 'Days with more recorded break time tend to have lower stress ratings.'
          : 'There is little clear link between recorded break time and stress ratings.';

  return {
    status: 'ready',
    days,
    coefficient,
    flag,
    message,
  };
}