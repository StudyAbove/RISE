import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import { fonts, textStyles } from '../../../theme/typography';
import type { StudyTimeBar } from '../utils/studyTimeDetails';

const CHART_HEIGHT = 150;
// Days with no study time still get a sliver, so the row of days reads clearly.
const EMPTY_BAR_HEIGHT = 4;

/**
 * "Daily study time" from the Figma "Study time" screen (#29): one bar per
 * day, week or month, with the best one darker.
 */
export function StudyTimeBarChart({
  title,
  bars,
  bestIndex,
}: {
  title: string;
  bars: StudyTimeBar[] | null;
  bestIndex: number | null;
}) {
  const most = Math.max(0, ...(bars ?? []).map((bar) => bar.seconds));

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>

      <View style={styles.bars}>
        {(bars ?? []).map((bar, index) => (
          <View
            key={index}
            accessible
            accessibilityLabel={`${bar.name}, ${formatStudyTime(bar.seconds)}`}
            style={styles.column}
          >
            <View style={styles.track}>
              <View
                style={[
                  styles.bar,
                  bar.seconds === 0
                    ? styles.emptyBar
                    : { height: `${(bar.seconds / most) * 100}%` },
                  index === bestIndex && styles.bestBar,
                ]}
              />
            </View>
            <Text style={styles.label} numberOfLines={1}>
              {bar.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 28,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  title: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
  },
  bars: {
    flexDirection: 'row',
    gap: 6,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  track: {
    width: '100%',
    maxWidth: 24,
    height: CHART_HEIGHT,
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: 6,
    backgroundColor: colors.softSage,
  },
  emptyBar: {
    height: EMPTY_BAR_HEIGHT,
    backgroundColor: colors.mistGreen,
  },
  bestBar: {
    backgroundColor: colors.eucalyptus,
  },
  label: {
    fontFamily: fonts.body.regular,
    fontSize: 11,
    color: colors.mutedGrayGreen,
  },
});
