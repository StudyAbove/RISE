import { format } from 'date-fns';

import type { CalendarEvent } from '../../../../models/CalendarEvent';
import type { OfficeHoursInfo, OfficeHoursSlot } from '../../../../repositories/officeHoursRepository';
import {
  buildAppointmentEmail,
  buildOfficeHoursDays,
  pageOfficeHoursDays,
  formatSlot,
  formatDayHeading,
  getLinkLabel,
  getOfficeHoursWeek,
  formatSuggestion,
  getBookingMode,
  groupByDay,
  getBusyTimes,
  getEventNotes,
  getMeetingPlace,
  suggestTimes,
} from '../officeHours';

// Monday, November 30, 2026 at 8:00 AM, local time.
const now = new Date(2026, 10, 30, 8, 0);

function slot(overrides: Partial<OfficeHoursSlot> = {}): OfficeHoursSlot {
  return {
    dayOfWeek: 2,
    start: '13:00',
    end: '14:00',
    location: null,
    bookingLink: null,
    requiredBooking: false,
    ...overrides,
  };
}

function info(slots: OfficeHoursSlot[]): OfficeHoursInfo {
  return { professorName: 'Dr. Jane Smith', professorEmail: 'jane.smith@example.edu', slots };
}

function event(start: Date, end: Date, overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: String(start.getTime()),
    userId: 'student',
    title: 'Class',
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    source: 'apple',
    ...overrides,
  };
}

describe('getBookingMode (#74)', () => {
  it('suggests times for set hours anyone can come to', () => {
    expect(getBookingMode(info([slot()])).kind).toBe('times');
    // Walk-in hours win over "or by appointment".
    expect(getBookingMode(info([slot(), slot({ dayOfWeek: null, start: null, end: null, requiredBooking: true })])).kind)
      .toBe('times');
  });

  it('sends a class with a booking page there, even with walk-in times', () => {
    expect(
      getBookingMode(
        info([slot({ dayOfWeek: 3 }), slot({ requiredBooking: true, bookingLink: 'https://calendar.app.google/x' })]),
      ),
    ).toEqual({ kind: 'link', link: 'https://calendar.app.google/x' });
  });

  it('sends the student to the professor’s booking page', () => {
    expect(getBookingMode(info([slot({ requiredBooking: true, bookingLink: 'https://calendar.google.com/x' })])))
      .toEqual({ kind: 'link', link: 'https://calendar.google.com/x' });
  });

  it('writes an email for appointment-only hours with no booking page', () => {
    expect(getBookingMode(info([slot({ dayOfWeek: null, start: null, end: null, requiredBooking: true })])))
      .toEqual({ kind: 'email' });
  });

  it('says when there are no office hours', () => {
    expect(getBookingMode(info([])).kind).toBe('none');
    expect(getBookingMode(null).kind).toBe('none');
  });
});

describe('suggestTimes (#74)', () => {
  const tuesdayAt = (hour: number, minute = 0) => new Date(2026, 11, 1, hour, minute);

  it('offers every free half hour in the coming week, as 15-minute meetings', () => {
    const times = suggestTimes({ kind: 'times', slots: [slot()] }, [], now);

    expect(times).toEqual([
      { start: tuesdayAt(13), end: tuesdayAt(13, 15) },
      { start: tuesdayAt(13, 30), end: tuesdayAt(13, 45) },
    ]);
  });

  it('works around the student’s calendar', () => {
    const busy = getBusyTimes([event(tuesdayAt(12, 30), tuesdayAt(13, 15))]);

    expect(suggestTimes({ kind: 'times', slots: [slot()] }, busy, now).map(({ start }) => start)).toEqual([
      tuesdayAt(13, 30),
    ]);
  });

  it('groups the times by day for the headings', () => {
    const times = suggestTimes({ kind: 'times', slots: [slot({ dayOfWeek: 1, start: '09:00', end: '10:00' }), slot()] }, [], now);
    const days = groupByDay(times);

    expect(days.map(({ day, times: dayTimes }) => [formatDayHeading(day, now), dayTimes.length])).toEqual([
      ['Today', 2],
      ['Tomorrow, Dec 1', 2],
    ]);
    expect(formatDayHeading(new Date(2026, 11, 3), now)).toBe('Thursday, Dec 3');
  });

  it('offers next week’s times too', () => {
    expect(suggestTimes({ kind: 'times', slots: [slot()] }, [], now, 1)[0].start).toEqual(new Date(2026, 11, 8, 13, 0));
  });

  it('ignores due dates and all-day events', () => {
    const busy = getBusyTimes([
      event(tuesdayAt(13), tuesdayAt(14), { eventType: 'assignment' }),
      event(new Date(2026, 11, 1), new Date(2026, 11, 2), { title: 'Holiday' }),
    ]);

    expect(busy).toEqual([]);
  });

  it('gives at least an hour’s notice', () => {
    const times = suggestTimes({ kind: 'times', slots: [slot({ dayOfWeek: 1, start: '08:30', end: '10:00' })] }, [], now);

    expect(times[0].start).toEqual(new Date(2026, 10, 30, 9, 0));
  });

  it('offers weekday times between 9 and 5 for appointments, up to 8 a day', () => {
    const days = groupByDay(suggestTimes({ kind: 'email' }, [], now));

    // Monday to Friday this week.
    expect(days).toHaveLength(5);
    expect(days.every(({ times }) => times.length === 8)).toBe(true);
    expect(days[0].times[0].start).toEqual(new Date(2026, 10, 30, 9, 0));
  });

  it('suggests nothing for a booking page or no office hours', () => {
    expect(suggestTimes({ kind: 'link', link: 'https://x' }, [], now)).toEqual([]);
    expect(suggestTimes({ kind: 'none' }, [], now)).toEqual([]);
  });
});

describe('office hours text (#74)', () => {
  it('describes each session and suggestion', () => {
    expect(formatSlot(slot())).toBe('Tue 1:00 – 2:00 PM');
    expect(formatSlot(slot({ start: '11:30', end: '12:30' }))).toBe('Tue 11:30 AM – 12:30 PM');
    expect(formatSlot(slot({ dayOfWeek: null }))).toBe('By appointment');

    const tomorrow = { start: new Date(2026, 11, 1, 13), end: new Date(2026, 11, 1, 13, 30) };
    expect(formatSuggestion(tomorrow, now)).toBe('Tomorrow · 1:00 – 1:30 PM');
  });

  it('lays the office hours out as a week, Monday first, with full times', () => {

    const week = getOfficeHoursWeek([
      slot({ dayOfWeek: 2, start: '13:00', end: '14:00' }),
      slot({ dayOfWeek: 2, start: '09:00', end: '09:30' }),
      slot({ dayOfWeek: 1, start: '09:00', end: '09:30' }),
      slot({ dayOfWeek: null, start: null, end: null, requiredBooking: true }),
    ]);

    expect(week.map(({ name, sessions }) => [name, sessions])).toEqual([
      ['Mon', ['9:00 – 9:30 AM']],
      ['Tue', ['9:00 – 9:30 AM', '1:00 – 2:00 PM']],
      ['Wed', []],
      ['Thu', []],
    ]);
    // Friday and the weekend show only when they have office hours.
    expect(getOfficeHoursWeek([slot({ dayOfWeek: 5 })]).map(({ name }) => name)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    expect(getOfficeHoursWeek([slot({ dayOfWeek: 6 })]).map(({ name }) => name)).toContain('Sat');
  });

  it('names a syllabus link by what it opens', () => {
    expect(getLinkLabel('https://csulb.zoom.us/j/1')).toBe('Join on Zoom');
    expect(getLinkLabel('https://calendar.google.com/calendar/appointments/schedules/x')).toBe('Open booking page');
    expect(getLinkLabel('https://example.edu/page')).toBe('Open link');
  });

  it('meets in the syllabus room, or on the Zoom link', () => {
    const tuesday = new Date(2026, 11, 1, 13);

    expect(getMeetingPlace([slot({ location: 'ECS 413' })], tuesday)).toBe('ECS 413');
    expect(getMeetingPlace([slot({ bookingLink: 'https://csulb.zoom.us/j/1' })], tuesday)).toBe('https://csulb.zoom.us/j/1');
    expect(getMeetingPlace([slot()], tuesday)).toBeNull();
  });

  it('puts the professor, office, and meeting link in the event notes', () => {
    const tuesday = new Date(2026, 11, 1, 13);

    expect(
      getEventNotes([slot({ location: 'ECS 413', bookingLink: 'https://csulb.zoom.us/j/1' })], tuesday, 'Neal Terrell'),
    ).toBe('With Neal Terrell\nOffice: ECS 413\nMeeting link: https://csulb.zoom.us/j/1\nAdded from Book office hours in RISE.');
    expect(getEventNotes([slot()], tuesday, null)).toBe('Added from Book office hours in RISE.');
  });

  it('writes a short email asking for the chosen time', () => {
    const email = buildAppointmentEmail('CECS 323', 'Dr. Jane Smith', {
      start: new Date(2026, 11, 2, 10),
      end: new Date(2026, 11, 2, 10, 30),
    });

    expect(email.subject).toBe('Office hours appointment for CECS 323');
    expect(email.body).toMatch(/^Dear Professor Smith,/);
    expect(email.body).toContain('Wednesday, December 2 at 10:00 AM');
    expect(buildAppointmentEmail('CECS 323', null, { start: new Date(), end: new Date() }).body).toMatch(/^Dear Professor,/);
  });
});

describe('office hours calendar (#74)', () => {
  it('gives each office hours day its own page, with just the hours around it', () => {
    const days = buildOfficeHoursDays(
      [
        slot({ dayOfWeek: 1, start: '09:00', end: '09:30' }),
        slot({ dayOfWeek: 2, start: '13:00', end: '14:00' }),
      ],
      [],
      now,
    );
    const pages = pageOfficeHoursDays(days);

    // Three weeks of Mondays and Tuesdays, one per page.
    expect(pages.map((page) => page.days.map(({ day }) => day.getDate()))).toEqual([[30], [1], [7], [8], [14], [15]]);
    // An hour either side, on the half hour: 8:00–10:30 and 12:00–3:00.
    expect(pages[0]).toMatchObject({ startHour: 8, endHour: 10.5 });
    expect(pages[1]).toMatchObject({ startHour: 12, endHour: 15 });
  });

  it('shows only half an hour around a day with several sessions', () => {
    const [tuesday] = pageOfficeHoursDays(
      buildOfficeHoursDays([slot({ start: '09:00', end: '09:30' }), slot({ start: '13:00', end: '14:00' })], [], now),
    );

    // 8:30 to 2:30, not 8:00 to 3:00.
    expect(tuesday).toMatchObject({ startHour: 8.5, endHour: 14.5 });
  });

  it('offers the free times inside each session, around the student’s events', () => {
    const [tuesday] = buildOfficeHoursDays(
      [slot()],
      [event(new Date(2026, 11, 1, 12, 30), new Date(2026, 11, 1, 13, 15), { title: 'CECS 448' })],
      now,
    );

    // Every free 15 minutes after the class ends at 1:15.
    expect(tuesday.times.map(({ start }) => format(start, 'h:mm'))).toEqual(['1:15', '1:30', '1:45']);
    expect(tuesday.events.map(({ title }) => title)).toEqual(['CECS 448']);
  });
});
