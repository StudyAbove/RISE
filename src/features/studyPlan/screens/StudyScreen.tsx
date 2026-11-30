import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import { TabPageHeader } from '../../../components/TabPageHeader';
import { TabScreenScrollView } from '../../../components/TabScreenScrollView';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { supabase } from '../../../lib/supabase';
import {
  fetchAssignments,
  type Assignment,
} from '../../../repositories/assignmentsRepository';
import { colors } from '../../../theme/colors';
import { textStyles } from '../../../theme/typography';
import { AssignmentCard } from '../../assignments/components/AssignmentCard';
import { SectionHeader } from '../../assignments/components/SectionHeader';
import type { MainTabParamList } from '../../navigation/types';
import { StudyProgressCard } from '../components/StudyProgressCard';
import { useMostImpactfulAssignment } from '../hooks/useMostImpactfulAssignment';
import { getStudyProgress } from '../utils/studyProgress';
import { getStudySections } from '../utils/studySections';

type LoadStatus = 'loading' | 'ready' | 'signedOut' | 'error';

export function StudyScreen() {
  const titleRef = useRef<Text>(null);
  const date = useCurrentDate();

  const navigation =
    useNavigation<BottomTabNavigationProp<MainTabParamList>>();

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [reloadCount, setReloadCount] = useState(0);

  const [refreshing, setRefreshing] = useState(false);

  // A pull-to-refresh keeps the sections on screen while it reloads.
  const isPullRefresh = useRef(false);
  const hasLoadedRef = useRef(false);

  const sections = useMemo(
    () => getStudySections(assignments, date),
    [assignments, date],
  );

  // Progress on everything due soon, including finished work.
  const progress = useMemo(
    () => getStudyProgress(assignments, date),
    [assignments, date],
  );

  // The assignment that matters most for grades gets a warning sign. Only
  // work shown here is ranked, so the warning is always on a visible card.
  const shownAssignments = useMemo(
    () => [...sections.overdue, ...sections.dueToday, ...sections.upcoming],
    [sections],
  );
  const mostImpactfulId = useMostImpactfulAssignment(shownAssignments, date);

  // Reload when the student opens this tab, pulls down, or taps Try again.
  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function loadAssignments() {
        if (!hasLoadedRef.current && !isPullRefresh.current) {
          setStatus('loading');
        }

        try {
          const { data, error } = await supabase.auth.getSession();

          if (!active) return;
          if (error) throw error;

          // Skipping the login screen does not create a real session.
          if (!data.session) {
            hasLoadedRef.current = false;
            setAssignments([]);
            setStatus('signedOut');
            return;
          }

          const loadedAssignments = await fetchAssignments();

          if (!active) return;

          hasLoadedRef.current = true;
          setAssignments(loadedAssignments);
          setStatus('ready');
        } catch {
          if (!active) return;

          if (!hasLoadedRef.current) {
            setAssignments([]);
            setStatus('error');
          } else {
            console.log('Could not refresh assignments; keeping the current list.');
          }
        } finally {
          isPullRefresh.current = false;
          setRefreshing(false);
        }
      }

      void loadAssignments();

      // Ignore a request's result if the student leaves this screen.
      return () => {
        active = false;
      };
    }, [reloadCount]),
  );

  const refreshAssignments = () => {
    setReloadCount((count) => count + 1);
  };

  const pullToRefresh = () => {
    isPullRefresh.current = true;
    setRefreshing(true);
    refreshAssignments();
  };

  const openList = () => navigation.navigate('List');

  return (
    <TabScreenScrollView
      focusTargetRef={titleRef}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={pullToRefresh}
          tintColor={colors.deepOlive}
          colors={[colors.deepOlive]}
        />
      }
    >
      {/* The sky, settings button and title, shared with List and Analytics. */}
      <TabPageHeader title="Study Plan" titleRef={titleRef} />

      <View style={styles.list}>
        {status === 'loading' && (
          <View style={styles.statusCard}>
            <ActivityIndicator color={colors.deepOlive} />

            <Text
              style={styles.statusText}
              accessibilityLiveRegion="polite"
            >
              Loading your assignments…
            </Text>
          </View>
        )}

        {status === 'signedOut' && (
          <View style={styles.statusCard}>
            <Text style={styles.statusText}>
              Sign in to RISE to view your assignments.
            </Text>
          </View>
        )}

        {status === 'error' && (
          <View style={styles.statusCard}>
            <Text accessibilityRole="alert" style={styles.statusText}>
              Couldn’t load your assignments.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={refreshAssignments}
              style={({ pressed }) => [
                styles.retryButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        )}

        {status === 'ready' && assignments.length === 0 && (
          <View style={styles.statusCard}>
            <Text style={styles.statusText}>
              No assignments to display.
            </Text>

            <Text style={styles.statusNote}>
              Connect and sync your Canvas courses to import assignments.
            </Text>
          </View>
        )}

        {/* Shown once there's work due soon to measure. */}
        {status === 'ready' && progress.total > 0 && (
          <View style={styles.section}>
            <StudyProgressCard progress={progress} />
          </View>
        )}

        {/* Overdue only appears when something is overdue. View all is on
            Upcoming only, so the page has one way to open List. */}
        {status === 'ready' && sections.overdue.length > 0 && (
          <View style={styles.section}>
            <SectionHeader
              title="Overdue"
              count={sections.overdue.length}
            />

            {sections.overdue.map((assignment) => (
              <AssignmentCard
                key={assignment.id}
                assignment={assignment}
                today={date}
                mostImpactful={assignment.id === mostImpactfulId}
              />
            ))}
          </View>
        )}

        {status === 'ready' && assignments.length > 0 && (
          <>
            <View style={styles.section}>
              <SectionHeader
                title="Due Today"
                count={sections.dueToday.length}
                colorByWorkload
              />

              {sections.dueToday.length === 0 && (
                <Text style={styles.emptyNote}>Nothing due today.</Text>
              )}

              {sections.dueToday.map((assignment) => (
                <AssignmentCard
                  key={assignment.id}
                  assignment={assignment}
                  today={date}
                  mostImpactful={assignment.id === mostImpactfulId}
                />
              ))}
            </View>

            <View style={styles.section}>
              <SectionHeader
                title="Upcoming"
                count={sections.upcoming.length}
                colorByWorkload
                linkText="View all"
                linkLabel="View all assignments"
                onLinkPress={openList}
              />

              {sections.upcoming.length === 0 && (
                <Text style={styles.emptyNote}>
                  Nothing else due this week.
                </Text>
              )}

              {sections.upcoming.map((assignment) => (
                <AssignmentCard
                  key={assignment.id}
                  assignment={assignment}
                  today={date}
                  mostImpactful={assignment.id === mostImpactfulId}
                />
              ))}
            </View>
          </>
        )}
      </View>
    </TabScreenScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingBottom: 36,
  },
  // Same gap below the title as before the shared header (8 + 16).
  list: {
    gap: 8,
    marginTop: 24,
  },
  // Spacing follows the Figma Study Planning Screen sections.
  section: {
    gap: 10,
    marginBottom: 16,
  },
  emptyNote: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
  },
  statusCard: {
    padding: 20,
    gap: 10,
    alignItems: 'center',
    backgroundColor: colors.softWhite,
    borderWidth: 1,
    borderColor: colors.mistGreen,
    borderRadius: 15,
  },
  statusText: {
    ...textStyles.body,
    color: colors.deepOlive,
    textAlign: 'center',
  },
  statusNote: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.mistGreen,
    justifyContent: 'center',
  },
  retryText: {
    ...textStyles.link,
    color: colors.deepOlive,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});