import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import ChevronIcon from '../../../../assets/icons/settings-chevron-right.svg';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { useMoodTrend } from '../hooks/useMoodTrend';
import { MoodTrendChart, describeMoodTrend } from './MoodTrendChart';
import { styles } from './MoodTrendsCard.styles';

/**
 * "Mood trends" on the Analytics overview (#52): a small chart of this
 * week's check-ins that opens the Mood screen, from the Figma "Analytics
 * Overview".
 */
export function MoodTrendsCard() {
  const navigation = useNavigation();
  const now = useCurrentDate();
  const { status, trend } = useMoodTrend('week', now);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        status === 'ready'
          ? `Mood trends. ${describeMoodTrend(trend.points, trend.checkInCount, 'this week')}`
          : 'Mood trends'
      }
      accessibilityHint="Opens your mood over the week, month, and all time."
      onPress={() => navigation.navigate('MoodTrends')}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Mood trends</Text>
        <ChevronIcon width={16} height={16} />
      </View>

      {status === 'ready' ? (
        <MoodTrendChart
          compact
          points={trend.points}
          checkInCount={trend.checkInCount}
          period="this week"
        />
      ) : (
        // Loading, or it couldn't load; the Mood screen shows any problem.
        <View style={styles.placeholder} />
      )}
    </Pressable>
  );
}
