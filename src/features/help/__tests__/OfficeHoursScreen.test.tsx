import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import type { OfficeHoursInfo } from '../../../repositories/officeHoursRepository';
import { OfficeHoursScreen } from '../screens/OfficeHoursScreen';

const mockFetchCourses = jest.fn();
const mockFetchOfficeHours = jest.fn();
const mockGetEvents = jest.fn();
const mockCreateEvent = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../../../components/BackButton', () => ({
  BackButton: () => null,
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));

jest.mock('../../../repositories/canvasRepository', () => ({
  fetchCanvasCourses: () => mockFetchCourses(),
}));

jest.mock('../../../repositories/officeHoursRepository', () => ({
  fetchOfficeHours: (courseId: string) => mockFetchOfficeHours(courseId),
}));

jest.mock('../../../repositories/calendarEventsRepository', () => ({
  getCalendarEventsInRange: () => mockGetEvents(),
}));

jest.mock('../../calendar/services/calendarEventSyncService', () => ({
  createCalendarEventWithSync: (input: unknown) => mockCreateEvent(input),
}));

const walkIn: OfficeHoursInfo = {
  professorName: 'Neal Terrell',
  professorEmail: 'neal.terrell@example.edu',
  slots: [{ dayOfWeek: 2, start: '13:00', end: '14:00', location: null, bookingLink: 'https://csulb.zoom.us/j/1', requiredBooking: false }],
};

const bookingPage: OfficeHoursInfo = {
  professorName: 'Fahd Albinali',
  professorEmail: null,
  slots: [{ dayOfWeek: 1, start: '09:00', end: '09:30', location: null, bookingLink: 'https://calendar.google.com/calendar/appointments/schedules/abc', requiredBooking: true }],
};

const byAppointment: OfficeHoursInfo = {
  professorName: 'Dr. Jane Smith',
  professorEmail: 'jane.smith@example.edu',
  slots: [{ dayOfWeek: null, start: null, end: null, location: null, bookingLink: null, requiredBooking: true }],
};

beforeEach(() => {
  // Monday, November 30, 2026 at 8:00 AM.
  jest.useFakeTimers({ now: new Date(2026, 10, 30, 8, 0) });

  mockFetchCourses.mockReset().mockResolvedValue([
    { id: 'c1', name: 'Database Fundamentals', code: 'CECS 323', color: 'sky', syncEnabled: true },
  ]);
  mockFetchOfficeHours.mockReset();
  mockGetEvents.mockReset().mockResolvedValue([]);
  mockCreateEvent.mockReset().mockImplementation(async (input) => ({
    event: { ...input, id: 'new', userId: 'student', source: 'rise' },
    status: 'saved-only',
    providerResults: [],
  }));
  jest.mocked(Clipboard.setStringAsync).mockClear();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function chooseClass() {
  await fireEvent.press(await screen.findByRole('button', { name: 'Class, Select a class' }));
  await fireEvent.press(screen.getByRole('button', { name: 'CECS 323, Database Fundamentals' }));
}

describe('OfficeHoursScreen (#74)', () => {
  it('suggests free times and adds the chosen one to the calendar for 15 minutes', async () => {
    mockFetchOfficeHours.mockResolvedValue(walkIn);
    // Busy at the start of office hours, so the first suggestion moves.
    mockGetEvents.mockResolvedValue([
      {
        id: 'e1',
        userId: 'student',
        title: 'CECS 448',
        startAt: new Date(2026, 11, 1, 12, 30).toISOString(),
        endAt: new Date(2026, 11, 1, 13, 15).toISOString(),
        source: 'apple',
      },
    ]);

    await render(<OfficeHoursScreen />);
    await chooseClass();

    // The calendar opens on the first office hours day with a free time,
    // showing the class that takes up the start of it.
    expect(await screen.findByRole('header', { name: 'Tuesday, Dec 1' })).toBeTruthy();
    expect(screen.getByLabelText('Busy: CECS 448, 12:30 – 1:15 PM')).toBeTruthy();

    // The syllabus hours, with the Zoom link tappable.
    expect(await screen.findByText('Office hours with Neal Terrell')).toBeTruthy();
    expect(screen.getByLabelText('Tuesday: 1:00 – 2:00 PM')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Join on Zoom' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('radio', { name: 'Tuesday, December 1, 1:30 – 1:45 PM' }));

    expect(screen.getByRole('radio', { name: 'Tuesday, December 1, 1:30 – 1:45 PM' }).props.accessibilityState).toMatchObject({
      selected: true,
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Add to calendar' }));

    await waitFor(() => expect(mockCreateEvent).toHaveBeenCalled());
    expect(mockCreateEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Office Hours for CECS 323',
        startAt: new Date(2026, 11, 1, 13, 30).toISOString(),
        endAt: new Date(2026, 11, 1, 13, 45).toISOString(),
        location: 'https://csulb.zoom.us/j/1',
      }),
    );
    // The button turns green and says what it's for.
    expect(await screen.findByText('Added for Tue, Dec 1 at 1:30 PM')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add to calendar' })).toBeNull();
  });

  it('keeps Add to calendar off until a time is chosen', async () => {
    mockFetchOfficeHours.mockResolvedValue(walkIn);

    await render(<OfficeHoursScreen />);
    await chooseClass();

    expect((await screen.findByRole('button', { name: 'Add to calendar' })).props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('sends the student to a booking page', async () => {
    mockFetchOfficeHours.mockResolvedValue(bookingPage);

    await render(<OfficeHoursScreen />);
    await chooseClass();

    expect(await screen.findByText('Booking required')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Open link' }));

    expect(Linking.openURL).toHaveBeenCalledWith('https://calendar.google.com/calendar/appointments/schedules/abc');
    // It stays one tap away after closing the popup.
    expect(screen.getByRole('link', { name: 'Open booking page' })).toBeTruthy();
  });

  it('writes an email asking for a free time when it’s by appointment', async () => {
    mockFetchOfficeHours.mockResolvedValue(byAppointment);

    await render(<OfficeHoursScreen />);
    await chooseClass();

    expect(await screen.findByText('By appointment')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Monday, November 30, 9:00 – 9:15 AM' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Write email' }));

    expect(screen.getByLabelText('Email message').props.value).toMatch(
      /^Dear Professor Smith,[\s\S]*Monday, November 30 at 9:00 AM/,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Copy email' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      expect.stringContaining('Subject: Office hours appointment for CECS 323'),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Open in Mail' }));
    expect(Linking.openURL).toHaveBeenCalledWith(expect.stringMatching(/^mailto:jane\.smith@example\.edu\?subject=/));
  });

  it('says when the syllabus has no office hours', async () => {
    mockFetchOfficeHours.mockResolvedValue({ ...walkIn, slots: [] });

    await render(<OfficeHoursScreen />);
    await chooseClass();

    expect(await screen.findByText('No office hours were found in this class’s syllabus.')).toBeTruthy();
  });

  it('says when the class has no syllabus yet', async () => {
    mockFetchOfficeHours.mockResolvedValue(null);

    await render(<OfficeHoursScreen />);
    await chooseClass();

    expect(await screen.findByText(/doesn’t have this class’s syllabus yet/)).toBeTruthy();
  });

  it('shows a full office hours day, and opens on the next one with free time', async () => {
    mockFetchOfficeHours.mockResolvedValue(walkIn);
    // Busy for all of this Tuesday's office hours.
    mockGetEvents.mockResolvedValue([
      {
        id: 'e1',
        userId: 'student',
        title: 'Club meeting',
        startAt: new Date(2026, 11, 1, 13).toISOString(),
        endAt: new Date(2026, 11, 1, 14).toISOString(),
        source: 'apple',
      },
    ]);

    await render(<OfficeHoursScreen />);
    await chooseClass();

    // Opens on next Tuesday, the first with a free time.
    expect(await screen.findByRole('header', { name: 'Tuesday, Dec 8' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Tuesday, December 8, 1:00 – 1:15 PM' })).toBeTruthy();

    // The full Tuesday says so above the calendar, not on top of the event.
    await fireEvent.press(screen.getByRole('button', { name: 'Earlier office hours' }));
    expect(screen.getByText('No free time this day. Try the next one.')).toBeTruthy();
  });

  it('moves to the next office hours day with the arrows', async () => {
    mockFetchOfficeHours.mockResolvedValue(walkIn);

    await render(<OfficeHoursScreen />);
    await chooseClass();

    expect(await screen.findByRole('header', { name: 'Tuesday, Dec 1' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Later office hours' }));

    expect(screen.getByRole('header', { name: 'Tuesday, Dec 8' })).toBeTruthy();
  });

  it('keeps the office hours when the same class is chosen again', async () => {
    mockFetchOfficeHours.mockResolvedValue(walkIn);

    await render(<OfficeHoursScreen />);
    await chooseClass();
    expect(await screen.findByText('Office hours with Neal Terrell')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Class, CECS 323' }));
    await fireEvent.press(screen.getByRole('button', { name: 'CECS 323, Database Fundamentals' }));

    expect(screen.getByText('Office hours with Neal Terrell')).toBeTruthy();
    expect(screen.queryByText(/doesn’t have this class’s syllabus yet/)).toBeNull();
  });

  it('sends a class with a booking page to it, even with walk-in times, without a calendar', async () => {
    mockFetchOfficeHours.mockResolvedValue({
      professorName: 'Fahd Albinali',
      professorEmail: null,
      slots: [
        { dayOfWeek: 3, start: '09:00', end: '09:30', location: 'ECS-211', bookingLink: null, requiredBooking: false },
        {
          dayOfWeek: 2,
          start: '11:00',
          end: '12:30',
          location: 'ECS-211',
          bookingLink: 'https://calendar.app.google/abc',
          requiredBooking: true,
        },
      ],
    });

    await render(<OfficeHoursScreen />);
    await chooseClass();

    // The Figma popup first; closing it leaves the booking page one tap away.
    expect(await screen.findByText('Booking required')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    // No calendar: the booking page knows which times are open.
    expect(screen.queryByText('Pick a time')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add to calendar' })).toBeNull();

    await fireEvent.press(screen.getByRole('link', { name: 'Open booking page' }));
    expect(Linking.openURL).toHaveBeenCalledWith('https://calendar.app.google/abc');
    expect(mockCreateEvent).not.toHaveBeenCalled();
  });
});
