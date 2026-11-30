import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '../../../components/BackButton';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { colors } from '../../../theme/colors';
import { MoodAverages } from '../components/MoodAverages';
import { MoodRangeSelector } from '../components/MoodRangeSelector';
import { MoodTrendChart } from '../components/MoodTrendChart';
import { useMoodTrend } from '../hooks/useMoodTrend';
import type { MoodRange } from '../utils/moodTrends';
import { styles } from './MoodTrendsScreen.styles';

/** The range in words, for VoiceOver and the averages caption. */
const PERIODS: Record<MoodRange, string> = {
  week: 'this week',
  month: 'this month',
  allTime: 'since your first check-in',
};

/**
 * Mood (#52): how the student's check-ins change over a week, a month, or
 * since their first one, and each emotion's average. From the Figma
 * "Analytics - Mood & Breaks" screen; the break cards there come with #69.
 */
export function MoodTrendsScreen() {
  const insets = useSafeAreaInsets();
  const now = useCurrentDate();
  const [range, setRange] = useState<MoodRange>('week');
  const { status, trend, reload } = useMoodTrend(range, now);
  const period = PERIODS[range];
  const checkIns = trend.checkInCount === 1 ? '1 check-in' : `${trend.checkInCount} check-ins`;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <View style={styles.backButton}>
        <BackButton />
      </View>

      <Text accessibilityRole="header" style={styles.title}>
        Mood
      </Text>
      <Text style={styles.subtitle}>How you’ve been feeling over time.</Text>

      <View style={styles.rangeSelector}>
        <MoodRangeSelector selected={range} onSelect={setRange} />
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          Mood trends
        </Text>

        {status === 'loading' && (
          <View style={styles.status}>
            <ActivityIndicator color={colors.deepOlive} />
            <Text style={styles.statusText} accessibilityLiveRegion="polite">
              Loading your check-ins…
            </Text>
          </View>
        )}

        {status === 'error' && (
          <View style={styles.status}>
            <Text style={styles.errorText} accessibilityRole="alert">
              Couldn’t load your check-ins.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={reload}
              hitSlop={12}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        )}

        {status === 'ready' && (
          <MoodTrendChart points={trend.points} checkInCount={trend.checkInCount} period={period} />
        )}
      </View>

      {status === 'ready' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            Averages
          </Text>
          <Text style={styles.cardCaption}>
            {trend.checkInCount > 0 ? `Out of 5, ${period} · ${checkIns}` : `Out of 5, ${period}`}
          </Text>
          <MoodAverages averages={trend.averages} />
        </View>
      )}
    </ScrollView>
  );
}
