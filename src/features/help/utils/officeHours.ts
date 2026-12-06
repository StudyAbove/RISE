import { addDays, addMinutes, format, isSameDay, setHours, setMinutes, startOfDay } from 'date-fns';

import type { CalendarEvent } from '../../../models/CalendarEvent';
import type { OfficeHoursInfo, OfficeHoursSlot } from '../../../repositories/officeHoursRepository';

/** How long the office hours event is, per #74 AC 2. */
export const MEETING_MINUTES = 15;

/** Suggested times start on the hour and half hour. */
const STEP_MINUTES = 30;

/** How many days one week of suggestions covers. */
const WEEK_DAYS = 7;

/** At most this many times a day, so a free day doesn't fill the screen. */
const MAX_PER_DAY = 8;

// Never suggest a time starting sooner than this, so there's time to get there.
const MIN_NOTICE_MINUTES = 60;

// For "by appointment", the hours to suggest asking for: weekdays 9 to 5.
const APPOINTMENT_HOURS = { start: '09:00', end: '17:00' };

/**
 * How the student books office hours for a class (#74):
 * - "times": set hours they can just show up to, so RISE adds one to the calendar.
 * - "link": the professor wants bookings through their own page.
 * - "email": by appointment, so RISE helps write an email asking for a time.
 * - "none": the syllabus has no office hours.
 */
export type BookingMode =
  | { kind: 'times'; slots: OfficeHoursSlot[] }
  | { kind: 'link'; link: string }
  | { kind: 'email' }
  | { kind: 'none' };

function hasTimes(slot: OfficeHoursSlot) {
  return slot.dayOfWeek !== null && slot.start !== null && slot.end !== null;
}

export function getBookingMode(info: OfficeHoursInfo | null): BookingMode {
  const slots = info?.slots ?? [];
  const walkIn = slots.filter((slot) => hasTimes(slot) && !slot.requiredBooking);
  const required = slots.filter((slot) => slot.requiredBooking);

  // A class with a booking page books every office hours time there, even
  // ones the syllabus lists as walk-in (e.g. CECS 491B), so RISE never adds
  // one to the calendar without it being booked.
  const bookingPage = required.find((slot) => slot.bookingLink)?.bookingLink ?? null;

  // Set hours anyone can come to take priority over "or by appointment".
  if (walkIn.length > 0) {
    const timed = slots.filter(hasTimes);
    return {
      kind: 'times',
      slots: bookingPage
        ? timed.map((slot) => ({ ...slot, requiredBooking: true, bookingLink: bookingPage }))
        : walkIn,
    };
  }

  if (bookingPage) return { kind: 'link', link: bookingPage };
  if (required.length > 0) return { kind: 'email' };

  return { kind: 'none' };
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Tue 1:00 – 2:00 PM" for one office-hours entry. */
export function formatSlot(slot: OfficeHoursSlot): string {
  if (!hasTimes(slot)) return 'By appointment';

  const today = new Date();
  return `${DAY_NAMES[slot.dayOfWeek!]} ${formatRange(atTime(today, slot.start!), atTime(today, slot.end!))}`;
}

/**
 * The syllabus's office hours by weekday, Monday first, for the week strip:
 * Monday to Thursday always, and Friday or the weekend only when they have
 * hours, since most professors don't hold them then (#74).
 */
export function getOfficeHoursWeek(slots: OfficeHoursSlot[]): { dayOfWeek: number; name: string; sessions: string[] }[] {
  const timed = slots.filter(hasTimes);
  const days = [1, 2, 3, 4, 5, 6, 0].filter(
    (dayOfWeek) => (dayOfWeek >= 1 && dayOfWeek <= 4) || timed.some((slot) => slot.dayOfWeek === dayOfWeek),
  );

  return days.map((dayOfWeek) => ({
    dayOfWeek,
    name: DAY_NAMES[dayOfWeek],
    sessions: [
      ...new Set(
        timed
          .filter((slot) => slot.dayOfWeek === dayOfWeek)
          .sort((a, b) => a.start!.localeCompare(b.start!))
          .map((slot) => formatRange(atTime(new Date(), slot.start!), atTime(new Date(), slot.end!))),
      ),
    ],
  }));
}

/** What a syllabus link is for, as a button label. */
export function getLinkLabel(link: string): string {
  if (/zoom\.(us|com)/i.test(link)) return 'Join on Zoom';
  if (/teams\.microsoft|meet\.google/i.test(link)) return 'Join the meeting';
  if (/appointments|calendar\.app\.google|calendly|booking|schedul/i.test(link)) return 'Open booking page';
  return 'Open link';
}

/** "1:00 – 1:30 PM", or "11:30 AM – 12:00 PM" across noon. */
export function formatRange(start: Date, end: Date): string {
  const sameHalf = format(start, 'a') === format(end, 'a');
  return `${format(start, sameHalf ? 'h:mm' : 'h:mm a')} – ${format(end, 'h:mm a')}`;
}

/** `day` at "HH:MM". */
function atTime(day: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return setMinutes(setHours(startOfDay(day), hours), minutes);
}

/**
 * Events that take up the student's time: classes, study blocks, plans.
 * Assignment due dates and all-day events don't.
 */
export function getBusyTimes(events: CalendarEvent[]): { start: Date; end: Date }[] {
  return events
    .filter((event) => event.eventType !== 'assignment' && !event.assignmentId)
    .map((event) => ({ start: new Date(event.startAt), end: new Date(event.endAt) }))
    .filter(({ start, end }) => {
      const minutes = (end.getTime() - start.getTime()) / 60000;
      return minutes > 0 && minutes < 20 * 60;
    });
}

export type Suggestion = {
  start: Date;
  end: Date;
  /** The page to book this time on, when the session needs booking first. */
  bookingLink?: string | null;
};

/**
 * Every free time in a week, on the hour and half hour, earliest first (#74): inside the set
 * office hours, or for "by appointment", weekdays between 9 and 5. Week 0 is
 * the coming seven days, week 1 the seven after.
 */
export function suggestTimes(
  mode: BookingMode,
  busy: { start: Date; end: Date }[],
  now: Date,
  week = 0,
): Suggestion[] {
  if (mode.kind !== 'times' && mode.kind !== 'email') return [];

  const windows =
    mode.kind === 'times'
      ? mode.slots.map((slot) => ({ dayOfWeek: slot.dayOfWeek!, start: slot.start!, end: slot.end! }))
      : [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, ...APPOINTMENT_HOURS }));

  const earliest = addMinutes(now, MIN_NOTICE_MINUTES);
  const isFree = (start: Date, end: Date) =>
    !busy.some((block) => block.start < end && block.end > start);

  const suggestions: Suggestion[] = [];

  for (let offset = week * WEEK_DAYS; offset < (week + 1) * WEEK_DAYS; offset++) {
    const day = addDays(startOfDay(now), offset);
    const today: Suggestion[] = [];

    for (const window of windows.filter((option) => option.dayOfWeek === day.getDay())) {
      const windowEnd = atTime(day, window.end);

      // Every half hour in the window that's free.
      for (let start = atTime(day, window.start); addMinutes(start, MEETING_MINUTES) <= windowEnd; start = addMinutes(start, STEP_MINUTES)) {
        const end = addMinutes(start, MEETING_MINUTES);
        if (start >= earliest && isFree(start, end)) today.push({ start, end });
      }
    }

    suggestions.push(...today.sort((x, y) => x.start.getTime() - y.start.getTime()).slice(0, MAX_PER_DAY));
  }

  return suggestions;
}

/** How many weeks the office hours calendar scrolls through. */
const CALENDAR_WEEKS = 3;

/** Hours shown before and after a page's office hours. */
const CALENDAR_PADDING_HOURS = 1;

export type CalendarEventBlock = { id: string; title: string; start: Date; end: Date };

/** One office hours day in the calendar picker (#74). */
export type OfficeHoursDay = {
  day: Date;
  /** The office hours sessions that day; bookingLink when one needs booking. */
  sessions: { start: Date; end: Date; bookingLink?: string | null }[];
  /** Free times to pick, on the hour and half hour. */
  times: Suggestion[];
  /** The student's own timed events, to show around the sessions. */
  events: CalendarEventBlock[];
};

/** One swipe of the calendar: one office hours day. */
export type OfficeHoursPage = {
  days: OfficeHoursDay[];
  /** The hours shown, from the first session less an hour to the last plus one. */
  startHour: number;
  endHour: number;
};

/**
 * Every office hours day in the next three weeks, with its free times and
 * the student's events around it, for the calendar picker (#74).
 */
export function buildOfficeHoursDays(
  slots: OfficeHoursSlot[],
  events: CalendarEvent[],
  now: Date,
): OfficeHoursDay[] {
  const busy = getBusyTimes(events);
  const days: OfficeHoursDay[] = [];

  for (let offset = 0; offset < CALENDAR_WEEKS * WEEK_DAYS; offset++) {
    const day = addDays(startOfDay(now), offset);
    const todays = slots.filter((slot) => hasTimes(slot) && slot.dayOfWeek === day.getDay());
    if (todays.length === 0) continue;

    const sessions = todays
      .map((slot) => ({
        start: atTime(day, slot.start!),
        end: atTime(day, slot.end!),
        bookingLink: slot.requiredBooking ? slot.bookingLink : null,
      }))
      .sort((a, b) => a.start.getTime() - b.start.getTime());

    // The same rules as the list of suggestions: free, on the hour and half
    // hour, with an hour's notice.
    const times = suggestTimesOnDay(sessions, busy, now);

    days.push({
      day,
      sessions,
      times,
      events: events
        .filter((event) => event.eventType !== 'assignment' && !event.assignmentId)
        .map((event) => ({ id: event.id, title: event.title, start: new Date(event.startAt), end: new Date(event.endAt) }))
        .filter(({ start, end }) => {
          const hours = (end.getTime() - start.getTime()) / 3_600_000;
          return hours > 0 && hours < 20 && start < addDays(day, 1) && end > day;
        }),
    });
  }

  return days;
}

/** Free times inside one day's sessions. */
function suggestTimesOnDay(
  sessions: { start: Date; end: Date; bookingLink?: string | null }[],
  busy: { start: Date; end: Date }[],
  now: Date,
): Suggestion[] {
  const earliest = addMinutes(now, MIN_NOTICE_MINUTES);
  const times: Suggestion[] = [];

  for (const session of sessions) {
    for (let start = session.start; addMinutes(start, MEETING_MINUTES) <= session.end; start = addMinutes(start, STEP_MINUTES)) {
      const end = addMinutes(start, MEETING_MINUTES);
      const free = !busy.some((block) => block.start < end && block.end > start);
      if (start >= earliest && free) times.push({ start, end, bookingLink: session.bookingLink ?? null });
    }
  }

  return times;
}

/**
 * Pages to swipe through, one office hours day each, showing only the hours
 * around that day's sessions.
 */
export function pageOfficeHoursDays(days: OfficeHoursDay[]): OfficeHoursPage[] {
  const hourOf = (date: Date) => date.getHours() + date.getMinutes() / 60;

  return days.map((day) => ({
    days: [day],
    startHour: Math.max(0, Math.floor(Math.min(...day.sessions.map((s) => hourOf(s.start)))) - CALENDAR_PADDING_HOURS),
    endHour: Math.min(24, Math.ceil(Math.max(...day.sessions.map((s) => hourOf(s.end)))) + CALENDAR_PADDING_HOURS),
  }));
}

/** Suggestions grouped by day, in order, for the day headings and their chips. */
export function groupByDay(suggestions: Suggestion[]): { day: Date; times: Suggestion[] }[] {
  const groups: { day: Date; times: Suggestion[] }[] = [];

  for (const time of suggestions) {
    const last = groups[groups.length - 1];
    if (last && isSameDay(last.day, time.start)) last.times.push(time);
    else groups.push({ day: startOfDay(time.start), times: [time] });
  }

  return groups;
}

/** "Today", "Tomorrow", or "Wednesday, Dec 2", for a day heading. */
export function formatDayHeading(day: Date, now: Date): string {
  if (isSameDay(day, now)) return 'Today';
  if (isSameDay(day, addDays(now, 1))) return `Tomorrow, ${format(day, 'MMM d')}`;
  return format(day, 'EEEE, MMM d');
}

/** "Tue, Dec 1 · 1:00 – 1:30 PM", or "Today · …" / "Tomorrow · …". */
export function formatSuggestion({ start, end }: Suggestion, now: Date): string {
  const day = isSameDay(start, now)
    ? 'Today'
    : isSameDay(start, addDays(now, 1))
      ? 'Tomorrow'
      : format(start, 'EEE, MMM d');

  return `${day} · ${formatRange(start, end)}`;
}

/**
 * Where to meet: the room from the syllabus, else the Zoom link for walk-in
 * hours, else null.
 */
export function getMeetingPlace(slots: OfficeHoursSlot[], start: Date): string | null {
  const slot =
    slots.find((option) => option.dayOfWeek === start.getDay() && option.location) ??
    slots.find((option) => option.location) ??
    slots.find((option) => option.bookingLink);

  return slot?.location ?? slot?.bookingLink ?? null;
}

/**
 * The office hours event's notes (#74): who it's with, the office from the
 * syllabus, and the Zoom or meeting link, one per line.
 */
export function getEventNotes(slots: OfficeHoursSlot[], start: Date, professorName: string | null): string {
  const sameDay = slots.filter((slot) => slot.dayOfWeek === start.getDay());
  const room = (sameDay.find((slot) => slot.location) ?? slots.find((slot) => slot.location))?.location;
  const link = (sameDay.find((slot) => slot.bookingLink) ?? slots.find((slot) => slot.bookingLink))?.bookingLink;

  return [
    professorName ? `With ${professorName}` : null,
    room ? `Office: ${room}` : null,
    link ? `Meeting link: ${link}` : null,
    'Added from Book office hours in RISE.',
  ]
    .filter(Boolean)
    .join('\n');
}

/** "Professor Smith", "Professor", from "Dr. Jane Smith". */
function greetingName(professorName: string | null) {
  const last = professorName
    ?.replace(/^(dr|prof|professor|mr|mrs|ms)\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .pop();

  return last ? `Professor ${last}` : 'Professor';
}

/**
 * A short email asking for an appointment at the chosen time (#74), for
 * office hours that are by appointment. The student can edit it before
 * copying it.
 */
export function buildAppointmentEmail(
  courseLabel: string,
  professorName: string | null,
  time: Suggestion,
): { subject: string; body: string } {
  const when = `${format(time.start, 'EEEE, MMMM d')} at ${format(time.start, 'h:mm a')}`;

  return {
    subject: `Office hours appointment for ${courseLabel}`,
    body:
      `Dear ${greetingName(professorName)},\n\n` +
      `I'm a student in your ${courseLabel} class, and I'd like to meet with you during office hours. ` +
      `Would you be available on ${when} for about ${MEETING_MINUTES} minutes? ` +
      `If that doesn't work, I'm happy to meet at another time that's better for you.\n\n` +
      `Thank you,\n`,
  };
}
