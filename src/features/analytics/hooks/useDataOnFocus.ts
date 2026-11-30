import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Loads data each time the screen comes into focus, so a session that just
 * ended or an assignment just finished counts (#29). null while loading the
 * first time, or when it couldn't load.
 */
export function useDataOnFocus<T>(load: () => Promise<T>, description: string): T | null {
  const [data, setData] = useState<T | null>(null);

  useFocusEffect(
    useCallback(() => {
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
    }, [load, description]),
  );

  return data;
}
