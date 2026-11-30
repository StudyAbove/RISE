import { format, parseISO } from 'date-fns';

import { loadAnalyticsDisabled } from '../features/settings/services/analyticsPreferenceService';
import { DEV_SKIP_AUTH } from '../lib/devFlags';
import { supabase } from '../lib/supabase';

/** The moods on Home's check-in card (#63), in the order they're shown. */
export const MOODS = ['stressed', 'tired', 'anxious', 'focused', 'motivated'] as const;

export type Mood = (typeof MOODS)[number];

/** 1 to 5 for each mood the student set. Moods they didn't set are left out. */
export type MoodRatings = Partial<Record<Mood, number>>;

const COLUMNS = MOODS.join(', ');

/** The student's own calendar day, e.g. "2026-11-28", so it matches their time zone. */
function toCheckInDate(day: Date) {
  return format(day, 'yyyy-MM-dd');
}

function isRating(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;
}

/** Only the moods with a rating, so empty columns don't come back as null. */
function toRatings(row: Record<string, unknown>): MoodRatings {
  const ratings: MoodRatings = {};

  for (const mood of MOODS) {
    if (isRating(row[mood])) ratings[mood] = row[mood];
  }

  return ratings;
}

/** The student's check-in for `day`, or null if they haven't checked in yet. */
export async function getCheckInForDay(day: Date): Promise<MoodRatings | null> {
  // With the dev login skip on, no one is signed in to load it for.
  if (DEV_SKIP_AUTH) {
    return null;
  }

  const { data, error } = await supabase
    .from('mood_check_ins')
    .select(COLUMNS)
    .eq('check_in_date', toCheckInDate(day))
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? toRatings(data as unknown as Record<string, unknown>) : null;
}

/** One day's check-in. `day` is midnight that day, in the student's time zone. */
export interface MoodCheckIn {
  day: Date;
  ratings: MoodRatings;
}

/**
 * The student's check-ins from `from` to `to` (both days included), oldest
 * first, for the mood trends on Analytics (#52). Without `from`, it starts at
 * their first check-in.
 */
export async function getCheckIns(from: Date | null, to: Date): Promise<MoodCheckIn[]> {
  if (DEV_SKIP_AUTH) {
    return [];
  }

  let query = supabase
    .from('mood_check_ins')
    .select(`check_in_date, ${COLUMNS}`)
    .lte('check_in_date', toCheckInDate(to));

  if (from) {
    query = query.gte('check_in_date', toCheckInDate(from));
  }

  const { data, error } = await query.order('check_in_date', { ascending: true });

  if (error) {
    throw error;
  }

  return ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => ({
    // parseISO reads a plain date as local midnight, not UTC.
    day: parseISO(row.check_in_date as string),
    ratings: toRatings(row),
  }));
}

/**
 * Saves the student's check-in for `day`, replacing any earlier one that day
 * (#63). Moods left out are saved as empty. Returns false when there's no one
 * signed in to save it for, or the student turned Analytics off.
 */
export async function saveCheckIn(day: Date, ratings: MoodRatings): Promise<boolean> {
  const rated = MOODS.filter((mood) => ratings[mood] !== undefined);

  if (rated.length === 0) {
    throw new Error('A check-in needs at least one mood.');
  }

  if (!rated.every((mood) => isRating(ratings[mood]))) {
    throw new Error('Each mood is rated from 1 to 5.');
  }

  if (DEV_SKIP_AUTH || (await loadAnalyticsDisabled())) {
    return false;
  }

  const row = {
    check_in_date: toCheckInDate(day),
    ...Object.fromEntries(MOODS.map((mood) => [mood, ratings[mood] ?? null])),
    updated_at: new Date().toISOString(),
  };

  // Supabase fills in the student; one check-in per day, so a second one
  // the same day replaces the first.
  const { error } = await supabase
    .from('mood_check_ins')
    .upsert(row, { onConflict: 'user_id,check_in_date' });

  if (error) {
    throw error;
  }

  return true;
}
