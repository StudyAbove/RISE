import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import {
  loadStreakTracking,
  saveStreakTrackingEnabled,
  type StreakTracking,
} from '../services/streakTrackingService';

const DEFAULT_TRACKING: StreakTracking = { enabled: true, pausedPeriods: [] };

/**
 * The student's streak tracking setting (#15), read again each time the
 * screen opens so a change in Settings shows up. Takes the user ID the
 * screen already loaded, so it doesn't ask Supabase for the session again.
 * Counts as on until the user is known.
 */
export function useStreakTracking(userId: string | null) {
  const [tracking, setTracking] = useState<StreakTracking>(DEFAULT_TRACKING);

  useFocusEffect(
    useCallback(() => {
      setTracking(userId ? loadStreakTracking(userId) : DEFAULT_TRACKING);
    }, [userId]),
  );

  const setEnabled = useCallback(
    (enabled: boolean) => {
      if (userId) setTracking(saveStreakTrackingEnabled(userId, enabled));
    },
    [userId],
  );

  return { tracking, setEnabled };
}
