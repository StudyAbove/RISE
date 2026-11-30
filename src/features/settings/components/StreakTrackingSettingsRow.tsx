import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import StreakFireIcon from '../../../../assets/icons/streak-fire.svg';
import { supabase } from '../../../lib/supabase';
import {
  loadStreakTracking,
  saveStreakTrackingEnabled,
} from '../../streak/services/streakTrackingService';
import { SettingsToggle } from './SettingsToggle';
// Same card as the Notifications row, so the two match.
import { styles } from './NotificationSettingsRow.styles';

/**
 * Turns streak tracking on or off (#15). Off pauses the streak: nothing
 * counts until it's turned back on.
 */
export function StreakTrackingSettingsRow() {
  const [userId, setUserId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { data } = await supabase.auth.getSession();
        const id = data.session?.user.id ?? null;

        if (!active || !id) return;

        setUserId(id);
        setEnabled(loadStreakTracking(id).enabled);
      } catch (error) {
        // Stays on and can't be changed; the rest of Settings still works.
        console.log('Could not load streak tracking setting:', error);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  function handleToggle() {
    if (!userId) return;

    setEnabled(saveStreakTrackingEnabled(userId, !enabled).enabled);
  }

  return (
    <View style={styles.card}>
      <StreakFireIcon width={24} height={24} style={styles.icon} />

      <Text style={styles.label}>Streak tracking</Text>

      <SettingsToggle
        value={enabled}
        onPress={handleToggle}
        label="Streak tracking"
        // Until we know whose setting it is.
        disabled={!userId}
      />
    </View>
  );
}
