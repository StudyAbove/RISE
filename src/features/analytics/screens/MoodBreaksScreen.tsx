import { BreakMoodInsight } from '../components/BreakMoodInsight';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ClockIcon from '../../../../assets/icons/clock.svg';
import { BackButton } from '../../../components/BackButton';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import type { AnalyticsStackParamList } from '../../navigation/types';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import { BreakStat } from '../components/BreakStat';
import { BreakTypesCard } from '../components/BreakTypesCard';
import { TrendUpIcon } from '../components/BreakIcons';
import { MoodChart } from '../components/MoodChart';
import { PeriodToggle } from '../components/PeriodToggle';
import { useDataOnFocus } from '../hooks/useDataOnFocus';
import type { AnalyticsPeriod } from '../utils/analyticsPeriods';
import { fetchAllBreakSessions, summarizeBreaks } from '../utils/breakSummary';
import { fetchAllMoodCheckIns, summarizeMood } from '../utils/moodTrends';
import { styles } from './MoodBreaksScreen.styles';

type Props = NativeStackScreenProps<AnalyticsStackParamList, 'MoodBreaks'>;

/**
 * Moods & Breaks (#29): mood trends, total break time and breaks taken, and
 * time on each kind of break. Opened from the Mood trends card on
 * Analytics, starting on the same Week / Month / Total choice.
 */
export function MoodBreaksScreen({ route }: Props) {
  const insets = useSafeAreaInsets();
  const now = useCurrentDate();
  const [period, setPeriod] = useState<AnalyticsPeriod>(route.params?.period ?? 'week');
  const moodCheckIns = useDataOnFocus(fetchAllMoodCheckIns, 'mood check-ins');
  const breakSessions = useDataOnFocus(fetchAllBreakSessions, 'breaks');

  const moodPoints = useMemo(
    () => (moodCheckIns === null ? null : summarizeMood(period, now, moodCheckIns)),
    [period, now, moodCheckIns],
  );
  const breaks = useMemo(
    () => (breakSessions === null ? null : summarizeBreaks(period, now, breakSessions)),
    [period, now, breakSessions],
  );
  const breakTime = breaks === null ? null : formatStudyTime(breaks.totalSeconds);
  const breakCount = breaks === null ? null : String(breaks.count);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
    >
      <BackButton />

      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Moods & Breaks
        </Text>
        <Text style={styles.subtitle}>How your wellbeing tracks with your work.</Text>
      </View>

      <PeriodToggle value={period} onChange={setPeriod} />

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          Mood Trends
        </Text>
        <MoodChart points={moodPoints} size="large" />
      </View>

      <View style={styles.statRow}>
        <View
          accessible
          accessibilityLabel={`Total break time, ${breakTime ?? 'not available'}`}
          style={styles.statCard}
        >
          <BreakStat icon={<ClockIcon width={26} height={26} />} value={breakTime} label="Total Break Time" />
        </View>
        <View
          accessible
          accessibilityLabel={`Total breaks, ${breakCount ?? 'not available'}`}
          style={styles.statCard}
        >
          <BreakStat icon={<TrendUpIcon />} value={breakCount} label="Total Breaks" />
        </View>
      </View>

      <BreakTypesCard types={breaks?.byType ?? null} change={breaks?.change ?? null} />

      <BreakMoodInsight
        period={period}
        now={now}
        sessions={breakSessions}
        checkIns={moodCheckIns}
      />
    </ScrollView>
  );
}
