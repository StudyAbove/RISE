import { addDays, differenceInMinutes, isSameDay, parseISO, startOfDay } from 'date-fns';

import type { CalendarEvent } from '../../../models/CalendarEvent';
import { getAllDayRange, isAllDayEvent } from '../../calendar/utils/allDayEvents';

/**
 * The student's own plans in the Weekly Forecast's summary: why the busiest
 * day is busy, and the big things happening this week, in a few words.
 */

const FORECAST_DAYS = 7;
// A plan at least this long is worth mentioning for the week.
const BIG_PLAN_MINUTES = 3 * 60;
// Names to list before "and 2 more".
const MAX_NAMED = 2;
// Longer event names are cut short so the summary stays short.
const MAX_NAME_LENGTH = 24;

/**
 * Events from the student's own life: not Canvas, not an assignment's event,
 * and not RISE's study blocks or their class times.
 */
export function isOwnPlan(event: CalendarEvent): boolean {
  return (
    event.source !== 'canvas' &&
    !event.assignmentId &&
    event.eventType !== 'study' &&
    event.eventType !== 'assignment' &&
    event.eventType !== 'class'
  );
}

function shortName(title: string) {
  const name = title.trim();
  return name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1).trimEnd()}…` : name;
}

/** "Work", "Work and Dentist", or "Work, Dentist, and 2 more". */
export function joinNames(names: string[]): string {
  const named = names.slice(0, MAX_NAMED);
  const more = names.length - named.length;

  if (more > 0) return `${named.join(', ')}, and ${more} more`;
  return named.join(' and ');
}

/**
 * Names of the plans on one day with times, one per name, e.g. ["Work",
 * "Dentist"]. A plan that repeats that day is named once.
 */
export function getPlansOn(events: CalendarEvent[], day: Date): string[] {
  const names = events
    .filter((event) => isOwnPlan(event) && !isAllDayEvent(event))
    .filter((event) => isSameDay(parseISO(event.startAt), day))
    .sort((a, b) => parseISO(a.startAt).getTime() - parseISO(b.startAt).getTime())
    .map((event) => shortName(event.title))
    .filter((name) => name.length > 0);

  return [...new Set(names)];
}

/** Whether an event is in the forecast's next 7 days. */
function isThisWeek(event: CalendarEvent, now: Date) {
  const weekStart = startOfDay(now).getTime();
  const weekEnd = addDays(startOfDay(now), FORECAST_DAYS + 1).getTime();
  const start = parseISO(event.startAt).getTime();
  const end = parseISO(event.endAt).getTime();

  return end > now.getTime() && start < weekEnd && end > weekStart;
}

/**
 * The week's big plans: all-day ones (a trip, a birthday) and ones of 3 hours
 * or more. The same plan on several days is combined, e.g. "Work (3 days)".
 * A one-time plan named in `skip`, already mentioned for the busiest day, is
 * left out.
 */
export function getWeekHighlights(
  events: CalendarEvent[],
  now: Date,
  skip: string[] = [],
): string[] {
  const days = new Map<string, { name: string; days: number }>();

  for (const event of events) {
    if (!isOwnPlan(event) || !isThisWeek(event, now)) continue;

    const allDay = getAllDayRange(event);
    const long =
      differenceInMinutes(parseISO(event.endAt), parseISO(event.startAt)) >= BIG_PLAN_MINUTES;
    if (!allDay && !long) continue;

    const name = shortName(event.title);
    if (!name) continue;

    // Same name, any capitalization, counts as the same plan.
    const key = name.toLowerCase();
    const entry = days.get(key) ?? { name, days: 0 };
    entry.days += 1;
    days.set(key, entry);
  }

  return [...days.values()]
    .filter(({ name, days: count }) => count > 1 || !skip.includes(name))
    .map(({ name, days: count }) => (count > 1 ? `${name} (${count} days)` : name));
}
