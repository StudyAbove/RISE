import type { StudySessionRecord } from '../../../repositories/studySessionsRepository';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import {
  describeChange,
  getPeriodRange,
  isInRange,
  type AnalyticsPeriod,
  type Change,
  type Range,
} from './analyticsPeriods';
import { getPeriodBuckets } from './periodBuckets';

export type StudyTimeBar = { label: string; name: string; seconds: number };

export type StudyTimeDetails = {
  /** e.g. "Daily study time". */
  chartTitle: string;
  bars: StudyTimeBar[];
  /** The bar with the most time, or null with none recorded. */
  bestIndex: number | null;
  /** null with no sessions in the period. */
  averageSessionSeconds: number | null;
  /** Left out for Total, or with no sessions in either period. */
  averageChange: Change | null;
  insight: { title: string; body: string };
};

const CHART_TITLES: Record<AnalyticsPeriod, string> = {
  week: 'Daily study time',
  month: 'Weekly study time',
  total: 'Monthly study time',
};

const BEST_NAMES: Record<AnalyticsPeriod, string> = {
  week: 'day',
  month: 'week',
  total: 'month',
};

function sessionsIn(sessions: StudySessionRecord[], range: Range | null) {
  return sessions.filter((session) => isInRange(session.startedAt, range));
}

function sumSeconds(sessions: StudySessionRecord[]) {
  return sessions.reduce((total, session) => total + session.focusedSeconds, 0);
}

function averageSeconds(sessions: StudySessionRecord[]): number | null {
  return sessions.length === 0 ? null : sumSeconds(sessions) / sessions.length;
}

function describeComparison(period: AnalyticsPeriod, current: number, previous: number | null) {
  if (previous === null) {
    return `You've studied ${formatStudyTime(current)} in all. Keep going.`;
  }

  const noun = period === 'week' ? 'week' : 'month';

  if (previous === 0) {
    return `You studied ${formatStudyTime(current)} this ${noun}. Keep going.`;
  }

  const percent = Math.round(((current - previous) / previous) * 100);

  if (percent > 0) return `You studied ${percent}% more this ${noun} than last. Keep going.`;
  if (percent < 0) return `You studied ${-percent}% less this ${noun} than last. Every session counts.`;
  return `You studied as much this ${noun} as last. Keep going.`;
}

/** What the Study time page shows for the chosen period (#29). */
export function summarizeStudyTime(
  period: AnalyticsPeriod,
  now: Date,
  sessions: StudySessionRecord[],
): StudyTimeDetails {
  const { current, previous, previousName } = getPeriodRange(period, now);
  const currentSessions = sessionsIn(sessions, current);
  const totalSeconds = sumSeconds(currentSessions);

  const bars = getPeriodBuckets(period, now, sessions[0]?.startedAt ?? null).map((bucket) => ({
    label: bucket.label,
    name: bucket.name,
    seconds: sumSeconds(sessionsIn(currentSessions, bucket)),
  }));

  // Ties go to the earlier one.
  const bestIndex =
    totalSeconds > 0
      ? bars.reduce((best, bar, index) => (bar.seconds > bars[best].seconds ? index : best), 0)
      : null;

  const averageSessionSeconds = averageSeconds(currentSessions);
  const previousSessions = previous ? sessionsIn(sessions, previous) : null;
  const previousAverage = previousSessions ? averageSeconds(previousSessions) : null;

  const averageChange =
    averageSessionSeconds !== null && previousAverage !== null && previousName
      ? describeChange(
          Math.round(((averageSessionSeconds - previousAverage) / previousAverage) * 100),
          previousName,
          (absolute) => `${absolute}%`,
        )
      : null;

  const insight =
    bestIndex === null
      ? {
          title: 'No study time yet',
          body: 'Start a focus session from an assignment, and your study habits show up here.',
        }
      : {
          title: `Your best ${BEST_NAMES[period]} was ${bars[bestIndex].name}`,
          body: describeComparison(
            period,
            totalSeconds,
            previousSessions ? sumSeconds(previousSessions) : null,
          ),
        };

  return {
    chartTitle: CHART_TITLES[period],
    bars,
    bestIndex,
    averageSessionSeconds,
    averageChange,
    insight,
  };
}
