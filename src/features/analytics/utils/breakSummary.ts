import {
  BREAK_KINDS,
  type BreakKind,
  type BreakSessionRecord,
} from '../../../repositories/breakSessionsRepository';
import {
  compareDurations,
  getPeriodRange,
  isInRange,
  type AnalyticsPeriod,
  type Change,
  type Range,
} from './analyticsPeriods';

/** Names on the Break Types card, from the Figma "Moods & Breaks" screen. */
export const BREAK_KIND_LABELS: Record<BreakKind, string> = {
  breathing: 'Deep Breathing',
  walk: 'Short Walk',
  stretch: 'Stretching',
  hydrate: 'Hydration',
};

export type BreakTypeTime = { breakType: BreakKind; label: string; seconds: number };

export type BreakSummary = {
  totalSeconds: number;
  count: number;
  /** Total break time compared with the period before; left out for Total. */
  change: Change | null;
  /** Every kind of break, most time first. */
  byType: BreakTypeTime[];
};

/** The Break tracker for the chosen period (#29). */
export function summarizeBreaks(
  period: AnalyticsPeriod,
  now: Date,
  breaks: BreakSessionRecord[],
): BreakSummary {
  const { current, previous, previousName } = getPeriodRange(period, now);
  const inRange = (range: Range | null) => breaks.filter((entry) => isInRange(entry.startedAt, range));
  const sum = (entries: BreakSessionRecord[]) =>
    entries.reduce((total, entry) => total + entry.durationSeconds, 0);

  const currentBreaks = inRange(current);
  const totalSeconds = sum(currentBreaks);

  // Ties keep the order the Figma lists them in.
  const byType = BREAK_KINDS.map((breakType) => ({
    breakType,
    label: BREAK_KIND_LABELS[breakType],
    seconds: sum(currentBreaks.filter((entry) => entry.breakType === breakType)),
  })).sort((a, b) => b.seconds - a.seconds);

  return {
    totalSeconds,
    count: currentBreaks.length,
    change:
      previous && previousName
        ? compareDurations(totalSeconds, sum(inRange(previous)), previousName)
        : null,
    byType,
  };
}
