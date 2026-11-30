import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import {
  fetchAnalyticsDisabled,
  loadAnalyticsDisabled,
} from '../../settings/services/analyticsPreferenceService';

/**
 * Whether the student turned Analytics off in Settings, checked each time the
 * screen comes into focus, since it may have just changed in Settings or on
 * another device. This device's copy first, then the profile.
 *
 * null until this device's copy is read, so neither the charts nor the off
 * message flash up first.
 */
export function useAnalyticsDisabled(): boolean | null {
  const [analyticsDisabled, setAnalyticsDisabled] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      loadAnalyticsDisabled()
        .then((disabledOnDevice) => {
          if (!active) return;

          setAnalyticsDisabled(disabledOnDevice);

          return fetchAnalyticsDisabled().then((disabled) => {
            if (active) setAnalyticsDisabled(disabled);
          });
        })
        .catch((error: Error) => {
          console.log('Could not load analytics preference:', error.message);
        });

      return () => {
        active = false;
      };
    }, []),
  );

  return analyticsDisabled;
}
