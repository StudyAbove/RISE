import { StyleSheet, Text, View } from 'react-native';

import type { MoodCheckIn } from '../../../repositories/moodCheckInsRepository';
import { colors, statusColors } from '../../../theme/colors';
import { textStyles } from '../../../theme/typography';
import {
  getPeriodRange,
  isInRange,
  type AnalyticsPeriod,
} from '../utils/analyticsPeriods';
import type { BreakRecord } from '../utils/breakSummary';
import { getBreakMoodCorrelation } from '../utils/breakMoodCorrelation';

type Props = {
  period: AnalyticsPeriod;
  now: Date;
  sessions: BreakRecord[] | null;
  checkIns: MoodCheckIn[] | null;
};

export function BreakMoodInsight({
  period,
  now,
  sessions,
  checkIns,
}: Props) {
  if (sessions === null || checkIns === null) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>
          Mood and breaks
        </Text>
        <Text style={styles.caption}>
          Mood and break records are needed to show this pattern.
        </Text>
      </View>
    );
  }

  const { current } = getPeriodRange(period, now);

  const selectedBreaks = sessions
    .filter(
      (session) =>
        Number.isFinite(session.startedAt.getTime()) &&
        isInRange(session.startedAt, current),
    )
    .map((session) => ({
      startedAt: session.startedAt.toISOString(),
      durationSeconds: session.durationSeconds,
    }));

  const selectedCheckIns = checkIns.filter(
    (checkIn) => isInRange(checkIn.day, current),
  );

  const result = getBreakMoodCorrelation(
    selectedBreaks,
    selectedCheckIns,
    now,
  );

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        Mood and breaks
      </Text>

      {result.status === 'ready' && (
        <Text
          style={[
            styles.flag,
            result.flag === 'Warning' && styles.warning,
          ]}
        >
          Stress pattern: {result.flag}
        </Text>
      )}

      <Text style={styles.body}>{result.message}</Text>
      <Text style={styles.caption}>
        Based on {result.days} checked-in{' '}
        {result.days === 1 ? 'day' : 'days'} with a stress rating
        {' '}in the selected period.
      </Text>

      {result.status === 'ready' && (
        <Text style={styles.caption}>
          This pattern does not mean breaks cause stress.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    padding: 16,
    gap: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  title: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
  },
  body: {
    ...textStyles.body,
    color: colors.deepOlive,
  },
  caption: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
  },
  flag: {
    ...textStyles.caption,
    color: colors.deepOlive,
    backgroundColor: colors.mistGreen,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  warning: {
    color: statusColors.urgentRed,
    backgroundColor: colors.warmCream,
  },
});