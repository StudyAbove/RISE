import { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { TabPageHeader } from '../../../components/TabPageHeader';
import { TabScreenScrollView } from '../../../components/TabScreenScrollView';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { fetchCompletionDates } from '../../../repositories/assignmentsRepository';
import { fetchStudySessions } from '../../../repositories/studySessionsRepository';
import type { AnalyticsStackParamList } from '../../navigation/types';
import { ANALYTICS_OFF_MESSAGE } from '../../settings/analyticsCopy';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import { MoodAndBreaksCard } from '../components/MoodAndBreaksCard';
import { PeriodToggle } from '../components/PeriodToggle';
import { StudyOverviewCard } from '../components/StudyOverviewCard';
import { TimeByClassCard } from '../components/TimeByClassCard';
import { useAnalyticsDisabled } from '../hooks/useAnalyticsDisabled';
import { useDataOnFocus } from '../hooks/useDataOnFocus';
import {
  getPeriodRange,
  summarizeAnalytics,
  type AnalyticsPeriod,
} from '../utils/analyticsPeriods';
import { fetchAllBreakSessions, summarizeBreaks } from '../utils/breakSummary';
import { fetchAllMoodCheckIns, summarizeMood } from '../utils/moodTrends';
import { styles } from './AnalyticsScreen.styles';

/**
 * Main page of the Analytics tab, from the Figma "Analytics Overview" (#29):
 * a Week / Month / Total switch, assignments completed and time spent
 * studying compared with the period before, study time by class, and mood
 * trends with the Break tracker. Each loads on its own, so one failing
 * still shows the others.
 *
 * While the student has Analytics turned off in Settings, it says so in place
 * of their progress, and loads none of it.
 */
export function AnalyticsScreen() {
  const titleRef = useRef<Text>(null);
  const navigation = useNavigation<NativeStackNavigationProp<AnalyticsStackParamList>>();
  const now = useCurrentDate();
  const [period, setPeriod] = useState<AnalyticsPeriod>('week');

  const analyticsDisabled = useAnalyticsDisabled();
  const analyticsOn = analyticsDisabled === false;

  const sessions = useDataOnFocus(fetchStudySessions, 'study time', analyticsOn);
  const completionDates = useDataOnFocus(fetchCompletionDates, 'completed assignments', analyticsOn);
  const moodCheckIns = useDataOnFocus(fetchAllMoodCheckIns, 'mood check-ins', analyticsOn);
  const breakSessions = useDataOnFocus(fetchAllBreakSessions, 'breaks', analyticsOn);

  const { label } = getPeriodRange(period, now);
  const summary = useMemo(
    () => summarizeAnalytics(period, now, sessions ?? [], completionDates ?? []),
    [period, now, sessions, completionDates],
  );
  const moodPoints = useMemo(
    () => (moodCheckIns === null ? null : summarizeMood(period, now, moodCheckIns)),
    [period, now, moodCheckIns],
  );
  const breaks = useMemo(
    () => (breakSessions === null ? null : summarizeBreaks(period, now, breakSessions)),
    [period, now, breakSessions],
  );

  return (
    <TabScreenScrollView focusTargetRef={titleRef} contentContainerStyle={styles.container}>
      <TabPageHeader
        title="Analytics"
        subtitle="Your progress tells a bigger story."
        titleRef={titleRef}
      />

      {analyticsDisabled === null ? null : analyticsDisabled ? (
        <Text style={styles.offMessage}>{ANALYTICS_OFF_MESSAGE}</Text>
      ) : (
        <>
          <PeriodToggle value={period} onChange={setPeriod} style={styles.periodToggle} />
          <Text style={styles.periodLabel}>{label}</Text>

          <View style={styles.cards}>
            <StudyOverviewCard
              completed={{
                value: completionDates === null ? null : String(summary.completedCount),
                change: summary.completedChange,
              }}
              studyTime={{
                value: sessions === null ? null : formatStudyTime(summary.averageStudySeconds),
                change: summary.averageStudyChange,
              }}
              onPress={() => navigation.navigate('StudyTime', { period })}
            />

            <TimeByClassCard classes={sessions === null ? null : summary.timeByClass} />

            <MoodAndBreaksCard
              moodPoints={moodPoints}
              breaks={breaks}
              onPress={() => navigation.navigate('MoodBreaks', { period })}
            />
          </View>
        </>
      )}
    </TabScreenScrollView>
  );
}
