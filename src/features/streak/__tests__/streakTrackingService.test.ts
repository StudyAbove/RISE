import Storage from 'expo-sqlite/kv-store';

import {
  loadStreakTracking,
  saveStreakTrackingEnabled,
} from '../services/streakTrackingService';

const mockStore = new Map<string, string>();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: jest.fn((key: string) => mockStore.get(key) ?? null),
    setItemSync: jest.fn((key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

const monday = new Date(2026, 10, 9, 9, 0);
const wednesday = new Date(2026, 10, 11, 9, 0);

describe('streakTrackingService', () => {
  beforeEach(() => {
    mockStore.clear();
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is on with nothing paused by default', () => {
    expect(loadStreakTracking('student')).toEqual({ enabled: true, pausedPeriods: [] });
  });

  it('starts a paused period when turned off, and ends it when turned back on', () => {
    expect(saveStreakTrackingEnabled('student', false, monday)).toEqual({
      enabled: false,
      pausedPeriods: [{ start: monday, end: null }],
    });
    expect(loadStreakTracking('student').enabled).toBe(false);

    saveStreakTrackingEnabled('student', true, wednesday);

    expect(loadStreakTracking('student')).toEqual({
      enabled: true,
      pausedPeriods: [{ start: monday, end: wednesday }],
    });
  });

  it('keeps every paused period', () => {
    saveStreakTrackingEnabled('student', false, new Date(2026, 10, 1));
    saveStreakTrackingEnabled('student', true, new Date(2026, 10, 2));
    saveStreakTrackingEnabled('student', false, monday);

    expect(loadStreakTracking('student').pausedPeriods).toHaveLength(2);
  });

  it("doesn't add a period when the setting doesn't change", () => {
    saveStreakTrackingEnabled('student', true, monday);
    saveStreakTrackingEnabled('student', false, monday);
    saveStreakTrackingEnabled('student', false, wednesday);

    expect(loadStreakTracking('student').pausedPeriods).toEqual([{ start: monday, end: null }]);
  });

  it('returns the saved setting when saving fails', () => {
    jest.mocked(Storage.setItemSync).mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    expect(saveStreakTrackingEnabled('student', false, monday)).toEqual({
      enabled: true,
      pausedPeriods: [],
    });
    expect(loadStreakTracking('student').enabled).toBe(true);
  });

  it('keeps each account separate', () => {
    saveStreakTrackingEnabled('student-a', false, monday);

    expect(loadStreakTracking('student-a').enabled).toBe(false);
    expect(loadStreakTracking('student-b').enabled).toBe(true);
  });

  it('treats a damaged save as on', () => {
    mockStore.set('rise.streakTracking.student', 'not json');
    expect(loadStreakTracking('student')).toEqual({ enabled: true, pausedPeriods: [] });

    mockStore.set(
      'rise.streakTracking.student',
      JSON.stringify({
        enabled: false,
        pausedPeriods: [
          { start: 'not a date', end: null },
          // Ends before it starts.
          { start: '2026-11-10T00:00:00.000Z', end: '2026-11-09T00:00:00.000Z' },
          // A damaged end date must not count as still paused.
          { start: '2026-11-10T00:00:00.000Z', end: 'garbage' },
        ],
      }),
    );
    expect(loadStreakTracking('student')).toEqual({ enabled: true, pausedPeriods: [] });
  });
});
