import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { format } from 'date-fns';

import {
  getCheckInForDay,
  MOODS,
  saveCheckIn,
  type Mood,
  type MoodRatings,
} from '../../../repositories/moodCheckInsRepository';
import { loadAnalyticsDisabled } from '../../settings/services/analyticsPreferenceService';

/** 'analyticsOff': not saved, because the student turned Analytics off. */
export type MoodSaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'analyticsOff';

/** Everything the mood check-in card shows and does. */
export type MoodCheckIn = ReturnType<typeof useMoodCheckIn>;

/**
 * Today's mood check-in (#63): loads it when Home opens, holds the student's
 * changes, and saves them. A new day starts with nothing set. Home keeps this
 * state, not the card, so the carousel's copy of the card always matches it.
 */
export function useMoodCheckIn(today: Date) {
  const day = format(today, 'yyyy-MM-dd');

  // What's saved for today, or null before the first check-in.
  const [saved, setSaved] = useState<MoodRatings | null>(null);
  // The sliders, which may differ from what's saved until it's saved again.
  const [ratings, setRatings] = useState<MoodRatings>({});
  const [saveStatus, setSaveStatus] = useState<MoodSaveStatus>('idle');
  // The mood the student is rating right now.
  const [selectedMood, setSelectedMood] = useState<Mood>(MOODS[0]);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      setSaved(null);
      setRatings({});
      setSaveStatus('idle');

      getCheckInForDay(today)
        .then((loaded) => {
          if (!active || !loaded) return;

          setSaved(loaded);
          setRatings(loaded);
        })
        .catch(() => {
          // Still lets the student check in; saving shows any problem.
        });

      return () => {
        active = false;
      };
      // Only reload for a new day, not every minute the clock ticks.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [day]),
  );

  const setRating = useCallback((mood: Mood, value: number) => {
    setRatings((current) => ({ ...current, [mood]: value }));
    setSaveStatus('idle');
  }, []);

  const save = useCallback(async () => {
    // RISE doesn't keep mood history while Analytics is off in Settings.
    if (await loadAnalyticsDisabled()) {
      setSaveStatus('analyticsOff');
      return;
    }

    setSaveStatus('saving');

    try {
      await saveCheckIn(today, ratings);
      setSaved(ratings);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  }, [ratings, today]);

  const hasRating = Object.keys(ratings).length > 0;
  const changed = JSON.stringify(ratings) !== JSON.stringify(saved ?? {});

  return {
    ratings,
    setRating,
    selectedMood,
    selectMood: setSelectedMood,
    save,
    saveStatus,
    /** True once today's check-in exists, so the button says "Update". */
    checkedIn: saved !== null,
    /** At least one mood is set and something changed since it was saved. */
    canSave: hasRating && changed && saveStatus !== 'saving' && saveStatus !== 'analyticsOff',
  };
}
