import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Loads data each time the screen comes into focus, so a session that just
 * ended or an assignment just finished counts (#29). null while loading the
 * first time, or when it couldn't load.
 *
 * Nothing loads while `enabled` is false (e.g. Analytics is off in Settings);
 * it loads as soon as `enabled` turns true.
 */
export function useDataOnFocus<T>(
  load: () => Promise<T>,
  description: string,
  enabled = true,
): T | null {
  const [data, setData] = useState<T | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;

      let active = true;

      load()
        .then((result) => {
          if (active) setData(result);
        })
        .catch((error: Error) => {
          console.log(`Could not load ${description}:`, error.message);
          if (active) setData(null);
        });

      return () => {
        active = false;
      };
    }, [load, description, enabled]),
  );

  return data;
}
