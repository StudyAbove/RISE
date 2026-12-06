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
import { format, setHours, startOfDay } from 'date-fns';

import ChevronLeftIcon from '../../../../assets/icons/calendar/chevron-left.svg';
import {
  formatDayHeading,
  formatRange,
  type OfficeHoursPage,
  type Suggestion,
} from '../utils/officeHours';
import { CARD_PADDING, HOUR_HEIGHT, PAGE_INSET, styles } from './OfficeHoursCalendar.styles';

type Props = {
  pages: OfficeHoursPage[];
  /** The chosen time's start, in milliseconds. */
  chosen: number | null;
  onChoose: (time: Suggestion) => void;
  now: Date;
};

/** "Tue, Dec 8", or "Tue, Dec 8 – Wed, Dec 9" for a two-day page. */
function pageLabel(page: OfficeHoursPage) {
  const first = page.days[0].day;
  const last = page.days[page.days.length - 1].day;
  return page.days.length > 1
    ? `${format(first, 'EEE, MMM d')} – ${format(last, 'EEE, MMM d')}`
    : format(first, 'EEEE, MMM d');
}

/**
 * Book office hours as a small calendar (#74): each page is an office hours
 * day, or two in a row side by side, showing only the hours around the
 * sessions. The sessions are a soft band, the student's own events sit in
 * gray, and each free time is a block to tap. Swipe for the next office hours
 * day, into the following weeks.
 */
export function OfficeHoursCalendar({ pages, chosen, onChoose, now }: Props) {
  const scrollRef = useRef<ScrollView>(null);
  // A page is as wide as the card's inside; start from the screen's width so
  // the first page draws right away, then use the measured width.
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

  const onScrollEnd = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setPageIndex(Math.round(nativeEvent.contentOffset.x / width));
  };

  if (pages.length === 0) return null;

  const page = pages[Math.min(pageIndex, pages.length - 1)];

  return (
    <View style={styles.card} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width - 2 * CARD_PADDING)}>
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
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: firstOpen * width, y: 0 }}
        onMomentumScrollEnd={onScrollEnd}
      >
        {width > 0 &&
          pages.map((item) => {
            const hours = Array.from({ length: item.endHour - item.startHour + 1 }, (_, i) => item.startHour + i);
            const height = (item.endHour - item.startHour) * HOUR_HEIGHT;

            return (
              <View key={item.days[0].day.getTime()} style={[styles.page, { width }]}>
                {/* Hour labels down the left, shared by the page's days. */}
                <View style={styles.gutter}>
                  <View style={styles.dayHeaderSpace} />
                  <View style={{ height }}>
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
                      <Text numberOfLines={1} style={styles.dayHeader}>
                        {formatDayHeading(day.day, now)}
                      </Text>

                      <View style={[styles.grid, { height }]}>
                        {hours.map((hour) => (
                          <View key={hour} style={[styles.hourLine, { top: (hour - item.startHour) * HOUR_HEIGHT }]} />
                        ))}

                        {/* Office hours, as a soft band. */}
                        {day.sessions.map((session) => (
                          <View
                            key={session.start.getTime()}
                            style={[styles.session, { top: y(session.start), height: y(session.end) - y(session.start) }]}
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
                              style={[styles.event, { top: y(event.start), height: Math.max(18, y(event.end) - y(event.start)) }]}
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
                              accessibilityLabel={`${format(time.start, 'EEEE, MMMM d')}, ${formatRange(time.start, time.end)}`}
                              accessibilityState={{ selected }}
                              onPress={() => onChoose(time)}
                              style={({ pressed }) => [
                                styles.time,
                                { top: y(time.start) + 2 },
                                selected && styles.timeChosen,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={[styles.timeText, selected && styles.timeTextChosen]}>
                                {format(time.start, 'h:mm')}
                              </Text>
                            </Pressable>
                          );
                        })}

                        {day.times.length === 0 && (
                          <Text style={[styles.noTimes, { top: y(day.sessions[0].start) + 6 }]}>No free time</Text>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            );
          })}
      </ScrollView>

      <Text style={styles.pageCount}>
        {pageIndex + 1} of {pages.length} · swipe for more
      </Text>
    </View>
  );
}
