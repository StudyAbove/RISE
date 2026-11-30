import { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { startOfWeek } from 'date-fns';

import { TabPageHeader } from '../../../components/TabPageHeader';
import { TabScreenScrollView } from '../../../components/TabScreenScrollView';
import { fetchAssignments } from '../../../repositories/assignmentsRepository';
import { getTotalStudySeconds } from '../../../repositories/studySessionsRepository';
import { MoodTrendsCard } from '../../mood/components/MoodTrendsCard';
import {
  fetchAnalyticsDisabled,
  loadAnalyticsDisabled,
} from '../../settings/services/analyticsPreferenceService';
import { ANALYTICS_OFF_MESSAGE } from '../../settings/analyticsCopy';
import { CompletedAssignmentsCard } from '../components/CompletedAssignmentsCard';
import { StudyTimeCard } from '../components/StudyTimeCard';
import { countCompletedOnTime } from '../utils/completedAssignments';
import { styles } from './AnalyticsScreen.styles';

/**
 * Main page of the Analytics tab. Has the same sky, title and subtitle as
 * Study Plan and List, from the Figma "Analytics Overview" screen. The charts
 * come in the analytics stories.
 *
 * While the student has Analytics turned off in Settings, it says so in place
 * of their progress.
 */
export function AnalyticsScreen() {
  const titleRef = useRef<Text>(null);
  const [studySeconds, setStudySeconds] = useState<number | null>(null);
  const [completedCount, setCompletedCount] = useState<number | null>(null);
  // null until this device's copy of the choice is read, so neither the
  // charts nor the off message flash up first.
  const [analyticsDisabled, setAnalyticsDisabled] = useState<boolean | null>(null);

  // This week's recorded study time (#49) and assignments finished on time
  // (#28), from Monday, reloaded each time the tab opens so a session that
  // just ended or an assignment just finished counts. The Analytics choice
  // is checked each time too, since it may have just changed in Settings or
  // on another device.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });

      function loadStats() {
        fetchAssignments()
          .then((assignments) => {
            if (active) setCompletedCount(countCompletedOnTime(assignments, weekStart));
          })
          .catch((error: Error) => {
            console.log('Could not load completed assignments:', error.message);
            if (active) setCompletedCount(null);
          });

        getTotalStudySeconds(weekStart)
          .then((seconds) => {
            if (active) setStudySeconds(seconds);
          })
          .catch((error: Error) => {
            console.log('Could not load study time:', error.message);
            if (active) setStudySeconds(null);
          });
      }

      loadAnalyticsDisabled()
        .then((disabledOnDevice) => {
          if (!active) return;

          setAnalyticsDisabled(disabledOnDevice);
          if (!disabledOnDevice) loadStats();

          return fetchAnalyticsDisabled().then((disabled) => {
            if (!active) return;

            setAnalyticsDisabled(disabled);
            if (disabledOnDevice && !disabled) loadStats();
          });
        })
        .catch((error: Error) => {
          console.log('Could not load analytics preference:', error.message);
        });

      return () => {
        active = false;
      };
    }, []),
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
          <View style={styles.statRow}>
            <CompletedAssignmentsCard count={completedCount} />
            <StudyTimeCard seconds={studySeconds} />
          </View>
          <MoodTrendsCard />
        </>
      )}
    </TabScreenScrollView>
  );
}
