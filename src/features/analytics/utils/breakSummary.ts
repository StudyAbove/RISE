import { getBreakSessions, type BreakSession } from '../../../repositories/breakSessionsRepository';
import {
  compareDurations,
  getPeriodRange,
  isInRange,
  type AnalyticsPeriod,
  type Change,
  type Range,
} from './analyticsPeriods';

/**
 * Take a Break's options, opened during a focus session. Saved breaks store
 * the option's id as their type. Only these count for now; "Take a breath"
 * from the help menu isn't part of the Break tracker yet.
 */
export const BREAK_KINDS = ['walk', 'stretch', 'hydrate'] as const;

export type BreakKind = (typeof BREAK_KINDS)[number];

function isBreakKind(value: string): value is BreakKind {
  return (BREAK_KINDS as readonly string[]).includes(value);
}

/** Names on the Break Types card, from the Figma "Moods & Breaks" screen. */
export const BREAK_KIND_LABELS: Record<BreakKind, string> = {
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

/** A saved break, ready to total up. */
export type BreakRecord = { breakType: string; startedAt: Date; durationSeconds: number };

/** Every break saved for the student (#69), for the Break tracker (#29). */
export async function fetchAllBreakSessions(): Promise<BreakRecord[]> {
  const sessions: BreakSession[] = await getBreakSessions();
  return sessions.map((session) => ({
    breakType: session.breakType,
    startedAt: new Date(session.startedAt),
    durationSeconds: session.durationSeconds,
  }));
}

/**
 * The Break tracker for the chosen period (#29), from breaks taken during a
 * focus session: Take a Break's options, listed above.
 */
export function summarizeBreaks(
  period: AnalyticsPeriod,
  now: Date,
  breaks: BreakRecord[],
): BreakSummary {
  const { current, previous, previousName } = getPeriodRange(period, now);
  const focusBreaks = breaks.filter((entry) => isBreakKind(entry.breakType));
  const inRange = (range: Range | null) =>
    focusBreaks.filter((entry) => isInRange(entry.startedAt, range));
  const sum = (entries: BreakRecord[]) =>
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
