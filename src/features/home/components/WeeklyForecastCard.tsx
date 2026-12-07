import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import CalendarIcon from '../../../../assets/icons/home/forecast-calendar.svg';
import HelpIcon from '../../../../assets/icons/home/help-circle.svg';
import { colors } from '../../../theme/colors';
import { formatEstimate } from '../../assignments/utils/assignmentEstimate';
import {
  formatForecastDue,
  type ForecastItem,
  type WeeklyForecast,
} from '../utils/weeklyForecast';
import { styles } from './WeeklyForecastCard.styles';

interface WeeklyForecastCardProps {
  status: 'loading' | 'ready' | 'error';
  forecast: WeeklyForecast | null;
  now: Date;
  /** Opens the "Feeling stuck?" help menu (#70). */
  onHelpPress: () => void;
}

function ForecastRow({ item, now }: { item: ForecastItem; now: Date }) {
  const navigation = useNavigation();
  const name = item.courseLabel ? `${item.courseLabel} - ${item.title}` : item.title;
  const due = formatForecastDue(item.dueAt, now);
  const time = formatEstimate(item.minutes);

  const openAssignment = () =>
    navigation.navigate('AssignmentDetails', { assignmentId: item.assignmentId });

  // The class code opens that class's week; the rest of the row opens the
  // assignment (#61).
  const { courseId, courseLabel } = item;
  const openClass =
    courseId !== null && courseLabel !== null
      ? () => navigation.navigate('ClassWeek', { courseId, courseLabel })
      : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, due ${due}, about ${time}`}
      accessibilityHint="Opens assignment details"
      // VoiceOver reads the row as one button, so the class's week is an action on it.
      accessibilityActions={
        openClass ? [{ name: 'activate' }, { name: 'openClass', label: `${courseLabel} this week` }] : undefined
      }
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === 'openClass') openClass?.();
        else openAssignment();
      }}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={openAssignment}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.dot, { backgroundColor: item.courseColor }]} />

      {/* The class code and name are one piece of text, so a long name wraps
          back under the class code instead of being cut off. */}
      <Text style={styles.rowTitle}>
        {openClass ? (
          <>
            <Text
              accessibilityRole="button"
              accessibilityLabel={`${courseLabel} this week`}
              onPress={openClass}
              suppressHighlighting={false}
              style={styles.classLabel}
            >
              {courseLabel}
            </Text>
            {` - ${item.title}`}
          </>
        ) : (
          name
        )}
      </Text>

      <Text style={styles.rowDetail}>
        {due} • {time}
      </Text>
    </Pressable>
  );
}

/** The "Weekly forecast" card at the top of Home (#57). */
export function WeeklyForecastCard({ status, forecast, now, onHelpPress }: WeeklyForecastCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconCircle}>
          <CalendarIcon />
        </View>

        <View style={styles.headerText}>
          {status === 'loading' && (
            <View style={styles.statusRow}>
              <ActivityIndicator color={colors.deepOlive} />
              <Text style={styles.summary} accessibilityLiveRegion="polite">
                Looking at your week…
              </Text>
            </View>
          )}

          {status === 'error' && (
            <>
              <Text style={styles.title} accessibilityRole="header">
                Weekly forecast
              </Text>
              <Text style={styles.summary}>
                RISE couldn’t load your week. Check your connection and try again.
              </Text>
            </>
          )}

          {status === 'ready' && forecast && (
            <>
              <Text style={styles.title} accessibilityRole="header">
                {forecast.title}
              </Text>
              <Text style={styles.summary}>{forecast.summary}</Text>
              {forecast.alsoThisWeek && (
                <Text style={styles.alsoThisWeek}>{forecast.alsoThisWeek}</Text>
              )}
            </>
          )}
        </View>
      </View>

      {status === 'ready' && forecast && forecast.recommended.length > 0 && (
        <>
          <Text style={styles.listTitle}>Recommended to get ahead</Text>
          {forecast.recommended.map((item) => (
            <ForecastRow key={item.id} item={item} now={now} />
          ))}
        </>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Help"
        accessibilityHint="Opens breathing, extension, and office hours support"
        hitSlop={{ top: 9, bottom: 9 }}
        onPress={onHelpPress}
        style={({ pressed }) => [styles.helpButton, pressed && styles.pressed]}
      >
        <HelpIcon />
        <Text style={styles.helpLabel}>Help</Text>
      </Pressable>
    </View>
  );
}
