import { useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent, type Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { TabScreenScrollView } from '../../../components/TabScreenScrollView';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { HELP_OPTION_SCREENS, HelpPopup, type HelpOption } from '../../help/components/HelpPopup';
import { MoodCheckInCard } from '../../mood/components/MoodCheckInCard';
import { HighPriorityTasks } from '../components/HighPriorityTasks';
import { HomeHeader } from '../components/HomeHeader';
import { HomeSkyBackdrop } from '../components/HomeSkyBackdrop';
import { WeeklyForecastCard } from '../components/WeeklyForecastCard';
import { useHomeData } from '../hooks/useHomeData';
import { useStreakTracking } from '../../streak/hooks/useStreakTracking';
import { calculateStreak } from '../../streak/utils/streak';
import { useStudentFirstName } from '../hooks/useStudentFirstName';
import { getTimeOfDay } from '../utils/greeting';
import {
  getHighPriorityTasks,
  hasFinishedPriorityWorkToday,
} from '../utils/highPriorityTasks';
import { buildWeeklyForecast } from '../utils/weeklyForecast';

// How far the sky picture extends below the date, so the date sits on the hills.
const SKY_OVERLAP_BELOW_DATE = 8;

// Main page of the Home tab.
export function HomeScreen() {
  const greetingRef = useRef<Text>(null);
  const date = useCurrentDate();
  const firstName = useStudentFirstName();
  const { status, assignments, eventMinutesByDay, userId } = useHomeData();
  // Frozen while streak tracking is turned off (#15).
  const { tracking } = useStreakTracking(userId);

  const streakCount = useMemo(
    () =>
      status === 'ready'
        ? calculateStreak(assignments, date, tracking.pausedPeriods).current
        : null,
    [assignments, date, status, tracking.pausedPeriods],
  );

  const forecast = useMemo(
    () =>
      status === 'ready' ? buildWeeklyForecast(assignments, date, eventMinutesByDay) : null,
    [assignments, date, eventMinutesByDay, status],
  );
  const highPriorityTasks = useMemo(
    () => getHighPriorityTasks(assignments, date, eventMinutesByDay),
    [assignments, date, eventMinutesByDay],
  );
  // Where the header (and so the date line) ends, so the sky can line up with it.
  const [headerBottom, setHeaderBottom] = useState<number | null>(null);

  const navigation = useNavigation();
  const [helpVisible, setHelpVisible] = useState(false);

  // Close the help menu and open the tool the student picked.
  const openHelpOption = (option: HelpOption) => {
    setHelpVisible(false);
    navigation.navigate(HELP_OPTION_SCREENS[option]);
  };

  const handleHeaderLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    setHeaderBottom(layout.y + layout.height);
  };

  return (
    <TabScreenScrollView focusTargetRef={greetingRef}>
      {/* First so it draws behind the header. */}
      {headerBottom !== null && (
        <HomeSkyBackdrop
          timeOfDay={getTimeOfDay(date)}
          bottom={headerBottom + SKY_OVERLAP_BELOW_DATE}
        />
      )}
      <View onLayout={handleHeaderLayout}>
        <HomeHeader
          date={date}
          firstName={firstName}
          greetingRef={greetingRef}
          streakCount={streakCount}
        />
      </View>
      {status !== 'signedOut' && (
        <WeeklyForecastCard
          status={status}
          forecast={forecast}
          now={date}
          onHelpPress={() => setHelpVisible(true)}
        />
      )}
      {/* The forecast card shows loading and errors for both sections. */}
      {status === 'ready' && (
        <HighPriorityTasks
          tasks={highPriorityTasks}
          now={date}
          finishedPriorityWork={hasFinishedPriorityWorkToday(
            assignments,
            date,
            eventMinutesByDay,
          )}
        />
      )}
      {/* Below the tasks, as in Figma (#63). */}
      {status !== 'signedOut' && <MoodCheckInCard today={date} />}

      <HelpPopup
        visible={helpVisible}
        onSelect={openHelpOption}
        onClose={() => setHelpVisible(false)}
      />
    </TabScreenScrollView>
  );
}
