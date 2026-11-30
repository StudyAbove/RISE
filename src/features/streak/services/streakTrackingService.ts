import Storage from 'expo-sqlite/kv-store';

/*
 * Whether streak tracking is on (#15), kept on the phone like the
 * notification preference. Saved per account, so two students on one phone
 * don't share it.
 *
 * Turning tracking off pauses the streak instead of resetting it: nothing
 * turned in or missed while paused counts, and the streak picks up where it
 * left off once it's turned back on. Badges still count while paused.
 */

const STORAGE_KEY_PREFIX = 'rise.streakTracking.';

/** A time tracking was off. `end` is null while it's still off. */
export type PausedPeriod = { start: Date; end: Date | null };

export type StreakTracking = {
  enabled: boolean;
  pausedPeriods: PausedPeriod[];
};

const DEFAULT_TRACKING: StreakTracking = { enabled: true, pausedPeriods: [] };

function storageKey(userId: string) {
  return `${STORAGE_KEY_PREFIX}${userId}`;
}

function readDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;

  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** Keeps only periods that make sense, so a damaged save can't hide work. */
function readPausedPeriods(value: unknown): PausedPeriod[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((period): PausedPeriod[] => {
    const start = readDate(period?.start);
    if (!start) return [];

    // Null means still paused; a damaged end date drops the period instead.
    if (period?.end === null) return [{ start, end: null }];

    const end = readDate(period?.end);
    if (!end || end.getTime() < start.getTime()) return [];

    return [{ start, end }];
  });
}

/** The saved setting. On by default; anything unreadable counts as on. */
export function loadStreakTracking(userId: string): StreakTracking {
  try {
    const saved = Storage.getItemSync(storageKey(userId));

    if (!saved) return DEFAULT_TRACKING;

    const parsed: unknown = JSON.parse(saved);
    const record = parsed as { enabled?: unknown; pausedPeriods?: unknown } | null;
    const pausedPeriods = readPausedPeriods(record?.pausedPeriods);
    const stillPaused = pausedPeriods.some((period) => period.end === null);

    // Trust the periods over the flag, so the two can't disagree.
    return { enabled: !stillPaused, pausedPeriods };
  } catch (error) {
    console.log('Could not load streak tracking setting:', error);
    return DEFAULT_TRACKING;
  }
}

/**
 * Turns tracking on or off at `now` and saves it. Turning off starts a
 * paused period; turning on ends it. Returns the new setting, or the one
 * still saved if saving fails, so the toggle matches what's tracked.
 */
export function saveStreakTrackingEnabled(
  userId: string,
  enabled: boolean,
  now: Date = new Date(),
): StreakTracking {
  const current = loadStreakTracking(userId);

  if (current.enabled === enabled) return current;

  const pausedPeriods = enabled
    ? current.pausedPeriods.map((period) => (period.end === null ? { ...period, end: now } : period))
    : [...current.pausedPeriods, { start: now, end: null }];

  const next = { enabled, pausedPeriods };

  try {
    Storage.setItemSync(storageKey(userId), JSON.stringify(next));
  } catch (error) {
    console.log('Could not save streak tracking setting:', error);
    return current;
  }

  return next;
}
