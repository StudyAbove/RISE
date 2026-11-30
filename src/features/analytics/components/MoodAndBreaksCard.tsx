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

type Props = {
  moodPoints: MoodPoint[] | null;
  breaks: BreakSummary | null;
  onPress: () => void;
  onBreakPress?: () => void;
};

/** Separate mood and break-summary cards, as shown in Analytics Figma. */
export function MoodAndBreaksCard({
  moodPoints,
  breaks,
  onPress,
  onBreakPress,
}: Props) {
  const breakTime =
    breaks === null ? null : formatStudyTime(breaks.totalSeconds);
  const breakCount = breaks === null ? null : String(breaks.count);

  return (
    <View style={styles.group}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Mood trends. ${describeMoodPoints(moodPoints)}`}
        accessibilityHint="Opens Mood and Breaks"
        onPress={onPress}
        style={({ pressed }) => [
          styles.card,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.titleRow}>
          <Text style={styles.title}>Mood trends</Text>
          <ChevronRightIcon width={18} height={18} />
        </View>

        <MoodChart points={moodPoints} />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          `Total break time, ${breakTime ?? 'not available'}`,
          `Total breaks, ${breakCount ?? 'not available'}`,
          breaks?.change?.text,
        ].filter(Boolean).join('. ')}
        accessibilityHint="Opens Study Time"
        onPress={onBreakPress ?? onPress}
        style={({ pressed }) => [
          styles.card,
          styles.summaryCard,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.breaks}>
          <BreakStat
            icon={<ClockIcon width={26} height={26} />}
            value={breakTime}
            label="Total Break Time"
            change={breaks?.change}
          />
          <BreakStat
            icon={<TrendUpIcon />}
            value={breakCount}
            label="Total Breaks"
          />
        </View>

        <ChevronRightIcon width={18} height={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 16,
  },
  card: {
    padding: 16,
    gap: 12,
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
    gap: 8,
  },
  title: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
    flexShrink: 1,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  breaks: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
  },
});