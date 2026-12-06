import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as Clipboard from 'expo-clipboard';
import { addDays, format } from 'date-fns';

import type { CalendarEvent } from '../../../models/CalendarEvent';
import { fetchCanvasCourses, type CanvasCourse } from '../../../repositories/canvasRepository';
import { getCalendarEventsInRange } from '../../../repositories/calendarEventsRepository';
import { fetchOfficeHours, type OfficeHoursInfo } from '../../../repositories/officeHoursRepository';
import { colors } from '../../../theme/colors';
import { getCourseColor } from '../../../theme/courseColors';
import { getCourseTitle } from '../../canvas/utils/courseNames';
import { createCalendarEventWithSync } from '../../calendar/services/calendarEventSyncService';
import { BookingRequiredModal } from '../components/BookingRequiredModal';
import { DayPreview } from '../components/DayPreview';
import { OfficeHoursCalendar } from '../components/OfficeHoursCalendar';
import { OfficeHoursWeek } from '../components/OfficeHoursWeek';
import { HelpToolLayout } from '../components/HelpToolLayout';
import { SelectField } from '../components/SelectField';
import {
  buildAppointmentEmail,
  formatDayHeading,
  formatRange,
  getBookingMode,
  getBusyTimes,
  getEventNotes,
  buildOfficeHoursDays,
  getMeetingPlace,
  groupByDay,
  pageOfficeHoursDays,
  suggestTimes,
  type Suggestion,
} from '../utils/officeHours';
import { styles } from './OfficeHoursScreen.styles';

// How long "Copied!" shows on the button.
const COPIED_MS = 2000;

// How far ahead to read the calendar; a day past the suggestions.
const CALENDAR_DAYS = 15;

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

function courseLabel(course: CanvasCourse) {
  return course.code ?? course.name;
}

function CheckIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M20 6L9 17L4 12" stroke={colors.softWhite} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** "Tue, Dec 8 at 1:00 PM", for the added button. */
function addedFor(time: Suggestion) {
  return format(time.start, "EEE, MMM d 'at' h:mm a");
}

/** Opens a link from the syllabus. Ignores anything that isn't a web link. */
function openLink(url: string) {
  if (/^https?:\/\//i.test(url)) Linking.openURL(url).catch(() => {});
}

/**
 * "Book office hours", opened from the help menu (#70, #74). The student
 * picks a class, and RISE uses its syllabus to help:
 * - set hours: suggests free times around their calendar and adds the one
 *   they pick as a 15-minute event;
 * - by appointment: suggests times and writes an email asking for one;
 * - a booking page: sends them to it.
 */
export function OfficeHoursScreen() {
  const [courses, setCourses] = useState<CanvasCourse[]>([]);
  const [coursesStatus, setCoursesStatus] = useState<LoadStatus>('loading');
  const [courseId, setCourseId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);

  const [info, setInfo] = useState<OfficeHoursInfo | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [status, setStatus] = useState<LoadStatus>('idle');
  const [reloadCount, setReloadCount] = useState(0);

  // The chosen time's start, in milliseconds.
  const [chosen, setChosen] = useState<number | null>(null);
  const [nextWeekOpen, setNextWeekOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // The time just added to the calendar, so the button can say so.
  const [added, setAdded] = useState<Suggestion | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [linkPopupOpen, setLinkPopupOpen] = useState(false);

  const [email, setEmail] = useState<{ subject: string; body: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The same "now" for the whole visit, so suggestions don't shift while choosing.
  const [now] = useState(() => new Date());

  // The student's synced classes, for the Class dropdown.
  useEffect(() => {
    let active = true;

    fetchCanvasCourses()
      .then((loaded) => {
        if (!active) return;
        setCourses(loaded.filter((course) => course.syncEnabled));
        setCoursesStatus('ready');
      })
      .catch(() => {
        if (active) setCoursesStatus('error');
      });

    return () => {
      active = false;
    };
  }, []);

  // The chosen class's office hours, and the student's calendar to fit them around.
  useEffect(() => {
    if (!courseId) return;

    let active = true;
    setStatus('loading');

    Promise.all([fetchOfficeHours(courseId), getCalendarEventsInRange(now, addDays(now, CALENDAR_DAYS))])
      .then(([loadedInfo, loadedEvents]) => {
        if (!active) return;
        setInfo(loadedInfo);
        setEvents(loadedEvents);
        setStatus('ready');

        // A booking page goes straight to the Figma "Booking required" popup.
        if (getBookingMode(loadedInfo).kind === 'link') setLinkPopupOpen(true);
      })
      .catch(() => {
        if (active) setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [courseId, now, reloadCount]);

  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  const course = courses.find((option) => option.id === courseId) ?? null;
  const label = course ? courseLabel(course) : '';
  const accent = getCourseColor(course?.color);
  const courseColor = accent.color;
  const mode = useMemo(() => getBookingMode(info), [info]);
  const busy = useMemo(() => getBusyTimes(events), [events]);
  const thisWeek = useMemo(() => suggestTimes(mode, busy, now), [mode, busy, now]);
  const nextWeek = useMemo(() => suggestTimes(mode, busy, now, 1), [mode, busy, now]);
  // Next week shows on its own when this week has nothing free.
  const showNextWeek = nextWeekOpen || thisWeek.length === 0;
  const suggestions = useMemo(
    () => (showNextWeek ? [...thisWeek, ...nextWeek] : thisWeek),
    [showNextWeek, thisWeek, nextWeek],
  );
  const days = useMemo(() => groupByDay(suggestions), [suggestions]);
  // Set office hours are picked from a small calendar of the next 3 weeks.
  const calendarPages = useMemo(
    () => (mode.kind === 'times' ? pageOfficeHoursDays(buildOfficeHoursDays(mode.slots, events, now)) : []),
    [mode, events, now],
  );
  const pickable =
    mode.kind === 'times' ? calendarPages.flatMap((page) => page.days.flatMap((day) => day.times)) : suggestions;
  const chosenTime = pickable.find((time) => time.start.getTime() === chosen) ?? null;

  // Each class with its color and full name, like its assignment cards.
  const classOptions = useMemo(
    () =>
      courses.map((option) => ({
        value: option.id,
        label: courseLabel(option),
        description: getCourseTitle(option.name, option.code) ?? undefined,
        accent: getCourseColor(option.color).color,
      })),
    [courses],
  );

  const chooseClass = (id: string) => {
    setListOpen(false);
    // The same class again keeps what's already loaded for it.
    if (id === courseId) return;

    setCourseId(id);
    setInfo(null);
    setChosen(null);
    setAdded(null);
    setNextWeekOpen(false);
    setEmail(null);
    setMessage(null);
  };

  const chooseTime = (start: Date) => {
    setChosen(start.getTime());
    setAdded(null);
    setEmail(null);
    setMessage(null);
  };

  async function addToCalendar() {
    if (!chosenTime || mode.kind !== 'times' || saving) return;

    setSaving(true);
    setMessage(null);

    const place = getMeetingPlace(mode.slots, chosenTime.start);

    try {
      const result = await createCalendarEventWithSync({
        title: `Office Hours for ${label}`,
        startAt: chosenTime.start.toISOString(),
        endAt: chosenTime.end.toISOString(),
        location: place ?? undefined,
        description: getEventNotes(mode.slots, chosenTime.start, info?.professorName ?? null),
      });

      // The button turns green and says when; only a partial sync needs words.
      setMessage(
        result.status === 'partial' || result.status === 'failed'
          ? 'Added to your RISE calendar, but it couldn’t be copied to every connected calendar.'
          : null,
      );
      setAdded(chosenTime);
      // That time is taken now, so suggest around it.
      setEvents((current) => [...current, result.event]);
      setChosen(null);
    } catch {
      setMessage('Couldn’t add it to your calendar. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function copyEmail() {
    if (!email) return;

    await Clipboard.setStringAsync(`Subject: ${email.subject}\n\n${email.body}`);
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  function openInMail() {
    if (!email || !info?.professorEmail) return;

    const query = `subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`;
    Linking.openURL(`mailto:${info.professorEmail}?${query}`).catch(() => {});
  }

  const renderTimes = (title: string) => (
    <>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {thisWeek.length === 0 && (
        <Text style={styles.note}>
          {nextWeek.length === 0
            ? 'No free times in the next two weeks fit around your calendar.'
            : 'No free times this week fit around your calendar. Here’s next week.'}
        </Text>
      )}
      {days.length > 0 && (
        days.map(({ day, times }) => (
          <View key={day.getTime()} style={styles.day}>
            <Text style={styles.dayHeading}>{formatDayHeading(day, now)}</Text>
            <View style={styles.chips}>
              {times.map((time) => {
                const selected = chosen === time.start.getTime();

                return (
                  <Pressable
                    key={time.start.getTime()}
                    accessibilityRole="radio"
                    accessibilityLabel={`${format(time.start, 'EEEE, MMMM d')}, ${formatRange(time.start, time.end)}`}
                    accessibilityState={{ selected }}
                    onPress={() => chooseTime(time.start)}
                    style={({ pressed }) => [styles.chip, selected && styles.chipChosen, pressed && styles.pressed]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextChosen]}>
                      {format(time.start, 'h:mm a')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      )}
      {!showNextWeek && nextWeek.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => setNextWeekOpen(true)} style={styles.moreButton}>
          <Text style={styles.link}>See next week</Text>
        </Pressable>
      )}
      {chosenTime && <DayPreview time={chosenTime} events={events} label="Office hours" />}
    </>
  );

  return (
    <HelpToolLayout hills title="Book office hours" subtitle="Pick your class, then choose a time that works.">
      <View style={styles.form}>
        <SelectField
          label="Class"
          placeholder="Select a class"
          options={classOptions}
          selectedValue={courseId}
          open={listOpen}
          onToggle={() => setListOpen((open) => !open)}
          onSelect={chooseClass}
          disabled={coursesStatus !== 'ready' || courses.length === 0}
        />
        {coursesStatus === 'error' && (
          <Text accessibilityRole="alert" style={styles.note}>
            Couldn’t load your classes. Please try again later.
          </Text>
        )}
        {coursesStatus === 'ready' && courses.length === 0 && (
          <Text style={styles.note}>Sync your Canvas classes to choose one here.</Text>
        )}
      </View>

      {status === 'loading' && <ActivityIndicator color={colors.eucalyptus} style={styles.loading} />}

      {status === 'error' && (
        <View style={styles.section}>
          <Text accessibilityRole="alert" style={styles.note}>
            Couldn’t load the office hours.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setReloadCount((count) => count + 1)}>
            <Text style={styles.link}>Try again</Text>
          </Pressable>
        </View>
      )}

      {status === 'ready' && mode.kind === 'none' && (
        <View style={styles.section}>
          <Text style={styles.note}>
            {info
              ? 'No office hours were found in this class’s syllabus.'
              : 'RISE doesn’t have this class’s syllabus yet. Add it with the Rise extension on Canvas.'}
          </Text>
        </View>
      )}

      {status === 'ready' && mode.kind === 'link' && (
        <View style={styles.section}>
          <OfficeHoursWeek slots={info?.slots ?? []} professorName={info?.professorName ?? null} accent={accent} />
          <Text style={styles.note}>
            Your professor books office hours on their own scheduling page. Book a time there, then add it to
            your calendar.
          </Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => openLink(mode.link)}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.primaryButtonText}>Open scheduling page</Text>
          </Pressable>
        </View>
      )}

      {status === 'ready' && mode.kind === 'times' && (
        <View style={styles.section}>
          <OfficeHoursWeek slots={info?.slots ?? []} professorName={info?.professorName ?? null} accent={accent} />
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Pick a time
          </Text>
          {calendarPages.length === 0 ? (
            <Text style={styles.note}>No office hours in the next three weeks.</Text>
          ) : (
            <OfficeHoursCalendar
              pages={calendarPages}
              chosen={chosen}
              onChoose={(time) => chooseTime(time.start)}
              now={now}
              accent={accent}
            />
          )}
          {added && !chosenTime ? (
            // Added: the button turns green and says what it was booked for.
            <View accessible accessibilityRole="text" style={[styles.primaryButton, styles.addedButton]}>
              <CheckIcon />
              <Text style={[styles.primaryButtonText, styles.addedText]}>Added for {addedFor(added)}</Text>
            </View>
          ) : chosenTime?.bookingLink ? (
            // This session needs booking on the professor's page first.
            <>
              <Pressable
                accessibilityRole="link"
                accessibilityHint="Opens your professor's scheduling page to book this time"
                onPress={() => openLink(chosenTime.bookingLink!)}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.primaryButtonText}>Book on their scheduling page</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={addToCalendar}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryButtonText}>{saving ? 'Adding…' : 'Booked it? Add to calendar'}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !chosenTime || saving }}
              disabled={!chosenTime || saving}
              onPress={addToCalendar}
              style={({ pressed }) => [
                styles.primaryButton,
                (!chosenTime || saving) && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>{saving ? 'Adding…' : 'Add to calendar'}</Text>
            </Pressable>
          )}
        </View>
      )}

      {status === 'ready' && mode.kind === 'email' && (
        <View style={styles.section}>
          <View style={styles.infoCard}>
            <View style={styles.infoTitleRow}>
              <View style={[styles.courseDot, { backgroundColor: courseColor }]} />
              <Text style={styles.infoTitle}>By appointment</Text>
            </View>
            <Text style={styles.infoText}>
              {info?.professorName ?? 'Your professor'} meets by appointment. Pick a time you’re free, and RISE
              will write an email asking for it.
            </Text>
          </View>
          {renderTimes('Times you’re free')}

          {chosenTime && !email && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setEmail(buildAppointmentEmail(label, info?.professorName ?? null, chosenTime))}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>Write email</Text>
            </Pressable>
          )}

          {email && (
            <>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Email to {info?.professorEmail ?? 'your professor'}
              </Text>
              <View style={styles.emailCard}>
                <TextInput
                  accessibilityLabel="Email subject"
                  value={email.subject}
                  onChangeText={(subject) => setEmail({ ...email, subject })}
                  style={[styles.emailText, styles.emailSubject]}
                />
                <TextInput
                  accessibilityLabel="Email message"
                  multiline
                  value={email.body}
                  onChangeText={(body) => setEmail({ ...email, body })}
                  style={styles.emailText}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={copyEmail}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.primaryButtonText}>{copied ? 'Copied!' : 'Copy email'}</Text>
              </Pressable>
              {info?.professorEmail && (
                <Pressable
                  accessibilityRole="button"
                  onPress={openInMail}
                  style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                >
                  <Text style={styles.secondaryButtonText}>Open in Mail</Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      )}

      {message && (
        <Text accessibilityRole="alert" style={styles.message}>
          {message}
        </Text>
      )}

      <BookingRequiredModal
        visible={linkPopupOpen}
        onCancel={() => setLinkPopupOpen(false)}
        onOpenLink={() => {
          setLinkPopupOpen(false);
          if (mode.kind === 'link') openLink(mode.link);
        }}
      />
    </HelpToolLayout>
  );
}
