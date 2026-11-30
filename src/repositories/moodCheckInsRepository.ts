import { DEV_SKIP_AUTH } from '../lib/devFlags';
import { supabase } from '../lib/supabase';

/** How the student is feeling, from lowest to highest (#29). */
export const MOODS = ['low', 'neutral', 'good', 'fantastic'] as const;

export type Mood = (typeof MOODS)[number];

export type MoodCheckIn = { mood: Mood; checkedInAt: Date };

/** Saves how the student is feeling right now. */
export async function recordMoodCheckIn(mood: Mood): Promise<void> {
  if (DEV_SKIP_AUTH) {
    return;
  }

  const { error } = await supabase.from('mood_check_ins').insert({ mood });

  if (error) {
    throw error;
  }
}

// Read up to 1,000 check-ins in each request, Supabase's limit.
const PAGE_SIZE = 1000;

/** Every check-in, oldest first, for Mood trends on Analytics (#29). */
export async function fetchMoodCheckIns(): Promise<MoodCheckIn[]> {
  if (DEV_SKIP_AUTH) {
    return [];
  }

  const rows: { mood: Mood; checked_in_at: string }[] = [];

  while (true) {
    const { data, error } = await supabase
      .from('mood_check_ins')
      .select('mood, checked_in_at')
      .order('checked_in_at', { ascending: true })
      .order('id', { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    const batch = (data ?? []) as { mood: Mood; checked_in_at: string }[];
    rows.push(...batch);

    if (batch.length < PAGE_SIZE) break;
  }

  return rows.map((row) => ({ mood: row.mood, checkedInAt: new Date(row.checked_in_at) }));
}
