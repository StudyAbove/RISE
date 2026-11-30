import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { format } from 'date-fns';

import { getCheckIns, type MoodCheckIn } from '../../../repositories/moodCheckInsRepository';
import { getMoodTrend, getRangeStart, type MoodRange } from '../utils/moodTrends';

export type MoodTrendStatus = 'loading' | 'ready' | 'error';

/**
 * The student's mood trend for a range (#52). Loads when the screen opens,
 * when the range changes, and on a new day; `reload` tries again after an error.
 */
export function useMoodTrend(range: MoodRange, now: Date) {
  const day = format(now, 'yyyy-MM-dd');
  const [checkIns, setCheckIns] = useState<MoodCheckIn[]>([]);
  const [status, setStatus] = useState<MoodTrendStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      setStatus('loading');

      getCheckIns(getRangeStart(range, now), now)
        .then((loaded) => {
          if (!active) return;
          setCheckIns(loaded);
          setStatus('ready');
        })
        .catch((error: Error) => {
          console.log('Could not load mood check-ins:', error.message);
          if (active) setStatus('error');
        });

      return () => {
        active = false;
      };
      // Only reload for a new day, not every minute the clock ticks.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [range, day, attempt]),
  );

  const trend = useMemo(() => getMoodTrend(checkIns, range, now), [checkIns, range, now]);
  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  return { status, trend, reload };
}
