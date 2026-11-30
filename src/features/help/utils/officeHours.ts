import { addDays, addMinutes, format, isSameDay, setHours, setMinutes, startOfDay } from 'date-fns';

import type { CalendarEvent } from '../../../models/CalendarEvent';
import type { OfficeHoursInfo, OfficeHoursSlot } from '../../../repositories/officeHoursRepository';

/** How long the office hours event is. */
export const MEETING_MINUTES = 30;

/** How far ahead times are suggested. */
const DAYS_AHEAD = 14;

/** How many times to offer, so the student has a real choice. */
const MAX_SUGGESTIONS = 6;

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

  // Set hours anyone can come to take priority over "or by appointment".
  if (walkIn.length > 0) return { kind: 'times', slots: walkIn };

  const link = required.find((slot) => slot.bookingLink)?.bookingLink;
  if (link) return { kind: 'link', link };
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

export type Suggestion = { start: Date; end: Date };

/**
 * Free 30-minute times in the next two weeks, earliest first (#74). For set
 * office hours, the first free time in each session; for "by appointment",
 * the first free time each weekday between 9 and 5. Spreading them over
 * different days gives the student real options.
 */
export function suggestTimes(
  mode: BookingMode,
  busy: { start: Date; end: Date }[],
  now: Date,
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

  for (let offset = 0; offset < DAYS_AHEAD && suggestions.length < MAX_SUGGESTIONS; offset++) {
    const day = addDays(startOfDay(now), offset);

    for (const window of windows.filter((option) => option.dayOfWeek === day.getDay())) {
      const windowEnd = atTime(day, window.end);

      // Every half hour in the window, until one is free.
      for (let start = atTime(day, window.start); addMinutes(start, MEETING_MINUTES) <= windowEnd; start = addMinutes(start, MEETING_MINUTES)) {
        const end = addMinutes(start, MEETING_MINUTES);

        if (start >= earliest && isFree(start, end)) {
          suggestions.push({ start, end });
          break;
        }
      }
    }
  }

  return suggestions.sort((a, b) => a.start.getTime() - b.start.getTime()).slice(0, MAX_SUGGESTIONS);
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
