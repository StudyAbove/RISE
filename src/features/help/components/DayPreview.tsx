import { Text, View } from 'react-native';
import { format, setHours, startOfDay } from 'date-fns';

import type { CalendarEvent } from '../../../models/CalendarEvent';
import { formatRange, type Suggestion } from '../utils/officeHours';
import { HOUR_HEIGHT, styles } from './DayPreview.styles';

// Hours shown before and after the suggested time.
const HOURS_AROUND = 2;

type Props = {
  time: Suggestion;
  /** The student's events, to show what's around the suggested time. */
  events: CalendarEvent[];
  label: string;
};

/**
 * A slice of the student's calendar for the suggested day (#74): the hours
 * around the time, their events in gray, and the office hours in green, so
 * they can see how it fits.
 */
export function DayPreview({ time, events, label }: Props) {
  const day = startOfDay(time.start);
  const firstHour = Math.max(0, time.start.getHours() - HOURS_AROUND);
  const lastHour = Math.min(24, time.end.getHours() + (time.end.getMinutes() > 0 ? 1 : 0) + HOURS_AROUND);
  const top = setHours(day, firstHour);
  const bottom = setHours(day, lastHour);

  const toY = (date: Date) => ((date.getTime() - top.getTime()) / 3_600_000) * HOUR_HEIGHT;

  // Timed events in this window. Due dates and all-day events don't take up time.
  const nearby = events.filter((event) => {
    const start = new Date(event.startAt);
    const end = new Date(event.endAt);
    const allDay = end.getTime() - start.getTime() >= 20 * 3_600_000;
    return !event.assignmentId && event.eventType !== 'assignment' && !allDay && start < bottom && end > top;
  });

  const block = (start: Date, end: Date) => {
    const y = Math.max(0, toY(start));
    return { top: y, height: Math.max(14, Math.min(toY(end), toY(bottom)) - y) };
  };

  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, index) => setHours(day, firstHour + index));

  return (
    <View
      accessible
      accessibilityLabel={`${format(day, 'EEEE, MMMM d')}. ${label}, ${formatRange(time.start, time.end)}. ${
        nearby.length === 0 ? 'Nothing else around then.' : `Also that day: ${nearby.map((event) => event.title).join(', ')}.`
      }`}
      style={styles.card}
    >
      <Text style={styles.dayTitle}>{format(day, 'EEEE, MMMM d')}</Text>

      <View style={[styles.grid, { height: (lastHour - firstHour) * HOUR_HEIGHT }]}>
        {hours.map((hour) => (
          <View key={hour.getTime()} style={[styles.hourRow, { top: toY(hour) }]}>
            <Text style={styles.hourLabel}>{format(hour, 'h a')}</Text>
            <View style={styles.hourLine} />
          </View>
        ))}

        {nearby.map((event) => (
          <View key={event.id} style={[styles.event, block(new Date(event.startAt), new Date(event.endAt))]}>
            <Text numberOfLines={1} style={styles.eventText}>
              {event.title}
            </Text>
          </View>
        ))}

        <View style={[styles.event, styles.suggested, block(time.start, time.end)]}>
          <Text numberOfLines={1} style={[styles.eventText, styles.suggestedText]}>
            {label}
          </Text>
        </View>
      </View>
    </View>
  );
}
