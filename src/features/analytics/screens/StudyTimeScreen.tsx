import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ClockIcon from '../../../../assets/icons/clock.svg';
import LightbulbIcon from '../../../../assets/icons/help/lightbulb.svg';
import { BackButton } from '../../../components/BackButton';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { fetchStudySessions } from '../../../repositories/studySessionsRepository';
import { colors } from '../../../theme/colors';
import type { AnalyticsStackParamList } from '../../navigation/types';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import { ChangeLine } from '../components/ChangeLine';
import { PeriodToggle } from '../components/PeriodToggle';
import { StudyTimeBarChart } from '../components/StudyTimeBarChart';
import { useDataOnFocus } from '../hooks/useDataOnFocus';
import type { AnalyticsPeriod } from '../utils/analyticsPeriods';
import { summarizeStudyTime } from '../utils/studyTimeDetails';
import { styles } from './StudyTimeScreen.styles';

type Props = NativeStackScreenProps<AnalyticsStackParamList, 'StudyTime'>;

/**
 * Study time (#29): study time by day, week or month, the average session
 * length, and the student's best day. Opened from the study card on
 * Analytics, starting on the same Week / Month / Total choice.
 */
export function StudyTimeScreen({ route }: Props) {
  const insets = useSafeAreaInsets();
  const now = useCurrentDate();
  const [period, setPeriod] = useState<AnalyticsPeriod>(route.params?.period ?? 'week');
  const sessions = useDataOnFocus(fetchStudySessions, 'study time');

  const details = useMemo(
    () => summarizeStudyTime(period, now, sessions ?? []),
    [period, now, sessions],
  );
  const loaded = sessions !== null;
  const average =
    loaded && details.averageSessionSeconds !== null
      ? formatStudyTime(details.averageSessionSeconds)
      : '–';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
    >
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Total Study Time
        </Text>
        <Text style={styles.subtitle}>A closer look at your study habits.</Text>
        {/* After the full-width title so it sits on top and gets the taps. */}
        <View style={styles.backButtonContainer}>
          <BackButton />
        </View>
      </View>

      <PeriodToggle value={period} onChange={setPeriod} />

      <StudyTimeBarChart
        title={details.chartTitle}
        bars={loaded ? details.bars : null}
        bestIndex={details.bestIndex}
      />

      <View
        accessible
        accessibilityLabel={[
          `Average session length, ${average === '–' ? 'no sessions' : average}`,
          details.averageChange?.text,
        ]
          .filter(Boolean)
          .join(', ')}
        style={styles.averageCard}
      >
        <View style={styles.iconCircle}>
          <ClockIcon width={22} height={22} />
        </View>
        <View style={styles.averageText}>
          <Text style={styles.averageLabel}>Average session length</Text>
          <Text style={styles.averageValue}>{average}</Text>
          {details.averageChange && (
            <ChangeLine
              change={details.averageChange}
              showArrow={false}
              upColor={colors.softSage}
              style={styles.averageChange}
            />
          )}
        </View>
      </View>

      {loaded && (
        <View accessible style={styles.insightCard}>
          <View style={styles.insightIcon}>
            <LightbulbIcon width={22} height={22} />
          </View>
          <View style={styles.insightText}>
            <Text style={styles.insightTitle}>{details.insight.title}</Text>
            <Text style={styles.insightBody}>{details.insight.body}</Text>
          </View>
        </View>
      )}
    </ScrollView>
  );
}
