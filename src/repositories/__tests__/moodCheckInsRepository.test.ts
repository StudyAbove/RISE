import { getCheckInForDay, getCheckIns, saveCheckIn } from '../moodCheckInsRepository';

// Lets each test turn the dev login skip on or off.
const mockDevFlags = { skipAuth: false };

jest.mock('../../lib/devFlags', () => ({
  get DEV_SKIP_AUTH() {
    return mockDevFlags.skipAuth;
  },
}));

// Lets each test turn Analytics off.
let mockAnalyticsDisabled = false;

jest.mock('../../features/settings/services/analyticsPreferenceService', () => ({
  loadAnalyticsDisabled: () => mockAnalyticsDisabled,
}));

// Records each step of the query; awaiting it gives mockResult.
let mockResult: { data: unknown; error: unknown } = { data: null, error: null };
const mockFrom = jest.fn();
const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockUpsert = jest.fn();
const mockGte = jest.fn();
const mockLte = jest.fn();
const mockOrder = jest.fn();

jest.mock('../../lib/supabase', () => {
  const query = {
    select: (columns: string) => {
      mockSelect(columns);
      return query;
    },
    eq: (column: string, value: string) => {
      mockEq(column, value);
      return query;
    },
    gte: (column: string, value: string) => {
      mockGte(column, value);
      return query;
    },
    lte: (column: string, value: string) => {
      mockLte(column, value);
      return query;
    },
    order: (column: string, options: unknown) => {
      mockOrder(column, options);
      return query;
    },
    maybeSingle: () => query,
    upsert: (values: unknown, options: unknown) => {
      mockUpsert(values, options);
      return query;
    },
    then: (resolve: (value: unknown) => unknown) => resolve(mockResult),
  };

  return {
    supabase: {
      from: (table: string) => {
        mockFrom(table);
        return query;
      },
    },
  };
});

// Late on Saturday, November 28, 2026, local time: still the 28th for the
// student even though it's already the 29th in UTC.
const saturdayNight = new Date(2026, 10, 28, 23, 30);

describe('moodCheckInsRepository', () => {
  beforeEach(() => {
    mockDevFlags.skipAuth = false;
    mockAnalyticsDisabled = false;
    mockResult = { data: null, error: null };
    jest.clearAllMocks();
  });

  describe('getCheckInForDay', () => {
    it("loads the day's check-in by the student's own date", async () => {
      mockResult = {
        data: { stressed: 4, tired: null, anxious: 2, focused: null, motivated: 5 },
        error: null,
      };

      await expect(getCheckInForDay(saturdayNight)).resolves.toEqual({
        stressed: 4,
        anxious: 2,
        motivated: 5,
      });
      expect(mockFrom).toHaveBeenCalledWith('mood_check_ins');
      expect(mockSelect).toHaveBeenCalledWith('stressed, tired, anxious, focused, motivated');
      expect(mockEq).toHaveBeenCalledWith('check_in_date', '2026-11-28');
    });

    it("is null when the student hasn't checked in that day", async () => {
      await expect(getCheckInForDay(saturdayNight)).resolves.toBeNull();
    });

    it('passes on load errors', async () => {
      mockResult = { data: null, error: new Error('offline') };

      await expect(getCheckInForDay(saturdayNight)).rejects.toThrow('offline');
    });

    it("doesn't ask Supabase with the dev login skip on", async () => {
      mockDevFlags.skipAuth = true;

      await expect(getCheckInForDay(saturdayNight)).resolves.toBeNull();
      expect(mockFrom).not.toHaveBeenCalled();
    });
  });

  describe('getCheckIns', () => {
    const monday = new Date(2026, 10, 23);

    it("loads the student's check-ins between two days, oldest first", async () => {
      mockResult = {
        data: [
          { check_in_date: '2026-11-23', stressed: 2, tired: null, anxious: null, focused: 4, motivated: null },
          { check_in_date: '2026-11-25', stressed: null, tired: 5, anxious: null, focused: null, motivated: null },
        ],
        error: null,
      };

      await expect(getCheckIns(monday, saturdayNight)).resolves.toEqual([
        { day: new Date(2026, 10, 23), ratings: { stressed: 2, focused: 4 } },
        { day: new Date(2026, 10, 25), ratings: { tired: 5 } },
      ]);
      expect(mockFrom).toHaveBeenCalledWith('mood_check_ins');
      expect(mockSelect).toHaveBeenCalledWith(
        'check_in_date, stressed, tired, anxious, focused, motivated',
      );
      expect(mockGte).toHaveBeenCalledWith('check_in_date', '2026-11-23');
      // The student's own date, even though it's the 29th in UTC.
      expect(mockLte).toHaveBeenCalledWith('check_in_date', '2026-11-28');
      expect(mockOrder).toHaveBeenCalledWith('check_in_date', { ascending: true });
    });

    it('starts at the first check-in when there is no start day', async () => {
      mockResult = { data: [], error: null };

      await expect(getCheckIns(null, saturdayNight)).resolves.toEqual([]);
      expect(mockGte).not.toHaveBeenCalled();
      expect(mockLte).toHaveBeenCalledWith('check_in_date', '2026-11-28');
    });

    it('passes on load errors', async () => {
      mockResult = { data: null, error: new Error('offline') };

      await expect(getCheckIns(monday, saturdayNight)).rejects.toThrow('offline');
    });

    it("doesn't ask Supabase with the dev login skip on", async () => {
      mockDevFlags.skipAuth = true;

      await expect(getCheckIns(monday, saturdayNight)).resolves.toEqual([]);
      expect(mockFrom).not.toHaveBeenCalled();
    });
  });

  describe('saveCheckIn', () => {
    it("saves the day's ratings, leaving moods that weren't set empty", async () => {
      await expect(saveCheckIn(saturdayNight, { stressed: 4, focused: 3 })).resolves.toBe(true);

      expect(mockFrom).toHaveBeenCalledWith('mood_check_ins');
      expect(mockUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          check_in_date: '2026-11-28',
          stressed: 4,
          tired: null,
          anxious: null,
          focused: 3,
          motivated: null,
        }),
        // A second check-in the same day replaces the first.
        { onConflict: 'user_id,check_in_date' },
      );
    });

    it('needs at least one mood, each from 1 to 5', async () => {
      await expect(saveCheckIn(saturdayNight, {})).rejects.toThrow('at least one mood');
      await expect(saveCheckIn(saturdayNight, { stressed: 6 })).rejects.toThrow('1 to 5');
      await expect(saveCheckIn(saturdayNight, { tired: 2.5 })).rejects.toThrow('1 to 5');
      expect(mockUpsert).not.toHaveBeenCalled();
    });

    it('passes on save errors', async () => {
      mockResult = { data: null, error: new Error('offline') };

      await expect(saveCheckIn(saturdayNight, { tired: 2 })).rejects.toThrow('offline');
    });

    it("doesn't save while Analytics is off", async () => {
      mockAnalyticsDisabled = true;

      await expect(saveCheckIn(saturdayNight, { tired: 2 })).resolves.toBe(false);
      expect(mockUpsert).not.toHaveBeenCalled();
    });

    it("doesn't save with the dev login skip on", async () => {
      mockDevFlags.skipAuth = true;

      await expect(saveCheckIn(saturdayNight, { tired: 2 })).resolves.toBe(false);
      expect(mockUpsert).not.toHaveBeenCalled();
    });
  });
});
