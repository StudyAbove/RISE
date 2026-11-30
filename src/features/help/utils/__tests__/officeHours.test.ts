import type { CalendarEvent } from '../../../../models/CalendarEvent';
import type { OfficeHoursInfo, OfficeHoursSlot } from '../../../../repositories/officeHoursRepository';
import {
  buildAppointmentEmail,
  formatSlot,
  formatSuggestion,
  getBookingMode,
  getBusyTimes,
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

  it('offers the first free 30 minutes of each session, earliest first', () => {
    const times = suggestTimes({ kind: 'times', slots: [slot()] }, [], now);

    expect(times[0]).toEqual({ start: tuesdayAt(13), end: tuesdayAt(13, 30) });
    // Two weeks of Tuesdays.
    expect(times).toHaveLength(2);
  });

  it('works around the student’s calendar', () => {
    const busy = getBusyTimes([event(tuesdayAt(12, 30), tuesdayAt(13, 15))]);

    expect(suggestTimes({ kind: 'times', slots: [slot()] }, busy, now)[0].start).toEqual(tuesdayAt(13, 30));
  });

  it('skips a session with no free time', () => {
    const busy = getBusyTimes([event(tuesdayAt(13), tuesdayAt(14))]);

    expect(suggestTimes({ kind: 'times', slots: [slot()] }, busy, now)[0].start).toEqual(new Date(2026, 11, 8, 13, 0));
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

  it('offers weekday times between 9 and 5 for appointments, one a day', () => {
    const times = suggestTimes({ kind: 'email' }, [], now);

    expect(times).toHaveLength(6);
    expect(times.every(({ start }) => start.getDay() >= 1 && start.getDay() <= 5)).toBe(true);
    expect(times[0].start).toEqual(new Date(2026, 10, 30, 9, 0));
    expect(times[1].start).toEqual(tuesdayAt(9));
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

  it('meets in the syllabus room, or on the Zoom link', () => {
    const tuesday = new Date(2026, 11, 1, 13);

    expect(getMeetingPlace([slot({ location: 'ECS 413' })], tuesday)).toBe('ECS 413');
    expect(getMeetingPlace([slot({ bookingLink: 'https://csulb.zoom.us/j/1' })], tuesday)).toBe('https://csulb.zoom.us/j/1');
    expect(getMeetingPlace([slot()], tuesday)).toBeNull();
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
