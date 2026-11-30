import { Pressable, StyleSheet, Text, View } from 'react-native';

import ChevronRightIcon from '../../../../assets/icons/settings-chevron-right.svg';
import ClockIcon from '../../../../assets/icons/clock.svg';
import { colors } from '../../../theme/colors';
import { textStyles } from '../../../theme/typography';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import type { BreakSummary } from '../utils/breakSummary';
import type { MoodPoint } from '../utils/moodTrends';
import { BreakStat } from './BreakStat';
import { TrendUpIcon } from './BreakIcons';
import { describeMoodPoints, MoodChart } from './MoodChart';

/**
 * Mood trends with the Break tracker under it, on one card (#29). Tapping it
 * opens Moods & Breaks.
 */
export function MoodAndBreaksCard({
  moodPoints,
  breaks,
  onPress,
}: {
  moodPoints: MoodPoint[] | null;
  /** null while loading or when it couldn't load. */
  breaks: BreakSummary | null;
  onPress: () => void;
}) {
  const breakTime = breaks === null ? null : formatStudyTime(breaks.totalSeconds);
  const breakCount = breaks === null ? null : String(breaks.count);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        `Mood & Break Trends. ${describeMoodPoints(moodPoints)}`,
        `Total break time, ${breakTime ?? 'not available'}${breaks?.change ? `, ${breaks.change.text}` : ''}`,
        `Total breaks, ${breakCount ?? 'not available'}`,
      ].join('. ')}
      accessibilityHint="Opens Moods and Breaks"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.titleRow}>
        <Text style={styles.title}>Mood & Break Trends</Text>
        <ChevronRightIcon width={22} height={22} />
      </View>

      <MoodChart points={moodPoints} />

      <View style={styles.divider} />

      <View style={styles.breaks}>
        <BreakStat
          icon={<ClockIcon width={26} height={26} />}
          value={breakTime}
          label="Total Break Time"
          change={breaks?.change}
        />
        <BreakStat icon={<TrendUpIcon />} value={breakCount} label="Total Breaks" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  pressed: {
    opacity: 0.7,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
  },
  divider: {
    height: 1,
    backgroundColor: colors.mistGreen,
  },
  breaks: {
    flexDirection: 'row',
    gap: 16,
  },
});
