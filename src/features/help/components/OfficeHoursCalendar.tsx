import { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { format, setHours, startOfDay } from 'date-fns';

import ChevronLeftIcon from '../../../../assets/icons/calendar/chevron-left.svg';
import { colors } from '../../../theme/colors';
import {
  formatDayHeading,
  formatRange,
  type OfficeHoursPage,
  type Suggestion,
} from '../utils/officeHours';
import { HOUR_HEIGHT, LABEL_ROOM, PAGE_INSET, styles } from './OfficeHoursCalendar.styles';

type Props = {
  pages: OfficeHoursPage[];
  /** The chosen time's start, in milliseconds. */
  chosen: number | null;
  onChoose: (time: Suggestion) => void;
  now: Date;
  /** The class's color and its light tint, so the calendar matches the class. */
  accent: { color: string; tint: string };
};

/** "Tue, Dec 8", or "Tue, Dec 8 – Wed, Dec 9" for a two-day page. */
function pageLabel(page: OfficeHoursPage) {
  const first = page.days[0].day;
  const last = page.days[page.days.length - 1].day;
  return page.days.length > 1
    ? `${format(first, 'EEE, MMM d')} – ${format(last, 'EEE, MMM d')}`
    : format(first, 'EEEE, MMM d');
}

function CheckIcon() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M20 6L9 17L4 12" stroke={colors.deepOlive} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * Book office hours as a small calendar (#74): each page is one office hours
 * day, showing only the hours around its sessions. Office hours are tinted in the class's color, the student's own
 * events sit in gray, and each free time is a pill to tap. Swipe or use the
 * arrows for the next office hours day, into the following weeks.
 */
export function OfficeHoursCalendar({ pages, chosen, onChoose, now, accent }: Props) {
  const scrollRef = useRef<ScrollView>(null);
  // Pages are exactly as wide as the area they scroll in; start from the
  // screen's width so the first page draws right away, then measure.
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(Math.max(0, windowWidth - PAGE_INSET));
  // Open on the first page with a free time.
  const firstOpen = useMemo(
    () => Math.max(0, pages.findIndex((page) => page.days.some((day) => day.times.length > 0))),
    [pages],
  );
  const [pageIndex, setPageIndex] = useState(firstOpen);

  const goTo = (index: number) => {
    const next = Math.min(pages.length - 1, Math.max(0, index));
    setPageIndex(next);
    scrollRef.current?.scrollTo({ x: next * width, animated: true });
  };

  // Follows the page mostly in view while swiping, so the height and title
  // change as soon as the next day is more than half way in.
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const index = Math.min(pages.length - 1, Math.max(0, Math.round(nativeEvent.contentOffset.x / width)));
    if (index !== pageIndex) setPageIndex(index);
  };

  if (pages.length === 0) return null;

  const page = pages[Math.min(pageIndex, pages.length - 1)];
  // As tall as the page on screen, not the tallest page, so a short day has
  // no empty space under it.
  const pageHeight = (page.endHour - page.startHour) * HOUR_HEIGHT + 2 * LABEL_ROOM;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Earlier office hours"
          accessibilityState={{ disabled: pageIndex === 0 }}
          disabled={pageIndex === 0}
          hitSlop={10}
          onPress={() => goTo(pageIndex - 1)}
          style={[styles.arrow, pageIndex === 0 && styles.arrowOff]}
        >
          <ChevronLeftIcon width={9.9} height={13.9} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerText}>
          {pageLabel(page)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Later office hours"
          accessibilityState={{ disabled: pageIndex === pages.length - 1 }}
          disabled={pageIndex === pages.length - 1}
          hitSlop={10}
          onPress={() => goTo(pageIndex + 1)}
          style={[styles.arrow, pageIndex === pages.length - 1 && styles.arrowOff]}
        >
          {/* The calendar draws the right arrow as the left one flipped. */}
          <View style={styles.flipped}>
            <ChevronLeftIcon width={9.9} height={13.9} />
          </View>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        style={{ height: pageHeight }}
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: firstOpen * width, y: 0 }}
        onLayout={({ nativeEvent }) => {
          if (Math.abs(nativeEvent.layout.width - width) > 0.5) {
            setWidth(nativeEvent.layout.width);
            scrollRef.current?.scrollTo({ x: pageIndex * nativeEvent.layout.width, animated: false });
          }
        }}
        onScroll={onScroll}
        scrollEventThrottle={32}
      >
        {pages.map((item) => {
          const hours = Array.from({ length: item.endHour - item.startHour + 1 }, (_, i) => item.startHour + i);
          const height = (item.endHour - item.startHour) * HOUR_HEIGHT;
          const twoDays = item.days.length > 1;

          return (
            <View key={item.days[0].day.getTime()} style={[styles.page, { width }]}>
              {/* Hour labels down the left, shared by the page's days. */}
              <View style={styles.gutter}>
                {twoDays && <View style={styles.dayHeaderSpace} />}
                <View style={[styles.gutterHours, { height }]}>
                  {hours.map((hour) => (
                    <Text key={hour} style={[styles.hourLabel, { top: (hour - item.startHour) * HOUR_HEIGHT }]}>
                      {format(setHours(startOfDay(now), hour), 'h a')}
                    </Text>
                  ))}
                </View>
              </View>

              {item.days.map((day) => {
                const top = setHours(startOfDay(day.day), item.startHour).getTime();
                const bottom = setHours(startOfDay(day.day), item.endHour).getTime();
                const y = (date: Date) => ((Math.max(top, Math.min(bottom, date.getTime())) - top) / 3_600_000) * HOUR_HEIGHT;

                return (
                  <View key={day.day.getTime()} style={styles.column}>
                    {twoDays && (
                      <Text numberOfLines={1} style={styles.dayHeader}>
                        {formatDayHeading(day.day, now)}
                      </Text>
                    )}

                    <View style={[styles.grid, { height }]}>
                      {/* Hour lines, with lighter half-hour lines between. */}
                      {hours.map((hour, index) => (
                        <View key={hour}>
                          <View style={[styles.hourLine, { top: (hour - item.startHour) * HOUR_HEIGHT }]} />
                          {index < hours.length - 1 && (
                            <View
                              style={[styles.halfHourLine, { top: (hour - item.startHour + 0.5) * HOUR_HEIGHT }]}
                            />
                          )}
                        </View>
                      ))}

                      {/* Office hours, tinted in the class's color. */}
                      {day.sessions.map((session) => (
                        <View
                          key={session.start.getTime()}
                          style={[
                            styles.session,
                            {
                              top: y(session.start),
                              height: y(session.end) - y(session.start),
                              backgroundColor: accent.tint,
                              borderLeftColor: accent.color,
                            },
                          ]}
                        />
                      ))}

                      {/* The student's own events around it. */}
                      {day.events
                        .filter((event) => event.end.getTime() > top && event.start.getTime() < bottom)
                        .map((event) => (
                          <View
                            key={event.id}
                            accessible
                            accessibilityLabel={`Busy: ${event.title}, ${formatRange(event.start, event.end)}`}
                            style={[styles.event, { top: y(event.start), height: Math.max(20, y(event.end) - y(event.start)) }]}
                          >
                            <Text numberOfLines={1} style={styles.eventText}>
                              {event.title}
                            </Text>
                          </View>
                        ))}

                      {/* Free times to tap. */}
                      {day.times.map((time) => {
                        const selected = chosen === time.start.getTime();

                        return (
                          <Pressable
                            key={time.start.getTime()}
                            accessibilityRole="radio"
                            accessibilityLabel={`${format(time.start, 'EEEE, MMMM d')}, ${formatRange(time.start, time.end)}${
                              time.bookingLink ? ', needs booking' : ''
                            }`}
                            accessibilityState={{ selected }}
                            onPress={() => onChoose(time)}
                            style={({ pressed }) => [
                              styles.time,
                              { top: y(time.start) + 3, borderColor: accent.color },
                              selected && { backgroundColor: accent.color },
                              pressed && styles.pressed,
                            ]}
                          >
                            {selected && <CheckIcon />}
                            <Text style={[styles.timeText, selected && styles.timeTextChosen]}>
                              {format(time.start, 'h:mm a')}
                              {/* Booked on the professor's page, not just added. */}
                              {time.bookingLink ? ' · Book' : ''}
                            </Text>
                          </Pressable>
                        );
                      })}

                      {day.times.length === 0 && (
                        <Text style={[styles.noTimes, { top: y(day.sessions[0].start) + 8 }]}>No free time</Text>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

    </View>
  );
}
