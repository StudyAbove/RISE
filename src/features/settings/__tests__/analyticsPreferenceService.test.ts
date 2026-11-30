import {
  fetchAnalyticsDisabled,
  loadAnalyticsDisabled,
  saveAnalyticsDisabled,
} from '../services/analyticsPreferenceService';

const mockStore = new Map<string, string>();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => {
      mockStore.set(key, value);
    },
  },
}));

// Lets each test turn the device-only testing mode on or off.
const mockDevFlags = { localPreference: false };

jest.mock('../../../lib/devFlags', () => ({
  get DEV_LOCAL_ANALYTICS_PREFERENCE() {
    return mockDevFlags.localPreference;
  },
}));

// The signed-in student, and what each profile query gives back.
let mockUserId: string | null = 'student-a';
let mockResult: { data: unknown; error: unknown } = { data: null, error: null };
const mockUpdate = jest.fn();
const mockEq = jest.fn();

jest.mock('../../../lib/supabase', () => {
  const query = {
    select: () => query,
    update: (values: unknown) => {
      mockUpdate(values);
      return query;
    },
    eq: (column: string, value: string) => {
      mockEq(column, value);
      return query;
    },
    maybeSingle: () => Promise.resolve(mockResult),
  };

  const user = () => (mockUserId ? { id: mockUserId } : null);

  return {
    supabase: {
      auth: {
        getSession: async () => ({
          data: { session: mockUserId ? { user: user() } : null },
        }),
        getUser: async () => ({ data: { user: user() }, error: null }),
      },
      from: () => query,
    },
  };
});

beforeEach(() => {
  mockStore.clear();
  mockDevFlags.localPreference = false;
  mockUserId = 'student-a';
  mockResult = { data: null, error: null };
  jest.clearAllMocks();
});

describe('analyticsPreferenceService', () => {
  it('starts with Analytics on', async () => {
    await expect(loadAnalyticsDisabled()).resolves.toBe(false);
  });

  it("keeps each student's choice on this device separately", async () => {
    mockResult = { data: { analytics_disabled: true }, error: null };
    await saveAnalyticsDisabled(true);

    expect(mockStore.get('rise.analyticsDisabled.student-a')).toBe('true');
    await expect(loadAnalyticsDisabled()).resolves.toBe(true);

    // Another student signs in on the same device.
    mockUserId = 'student-b';

    await expect(loadAnalyticsDisabled()).resolves.toBe(false);
  });

  it('counts Analytics as on with no one signed in', async () => {
    mockStore.set('rise.analyticsDisabled.student-a', 'true');
    mockUserId = null;

    await expect(loadAnalyticsDisabled()).resolves.toBe(false);
    await expect(fetchAnalyticsDisabled()).resolves.toBe(false);
  });

  it("saves to the student's own profile and checks it changed", async () => {
    mockResult = { data: { analytics_disabled: true }, error: null };

    await saveAnalyticsDisabled(true);

    expect(mockUpdate).toHaveBeenCalledWith({ analytics_disabled: true });
    expect(mockEq).toHaveBeenCalledWith('id', 'student-a');
  });

  it('fails, and keeps the old choice on this device, when no profile was updated', async () => {
    mockResult = { data: null, error: null };

    await expect(saveAnalyticsDisabled(true)).rejects.toThrow('The profile was not updated.');
    expect(mockStore.has('rise.analyticsDisabled.student-a')).toBe(false);
  });

  it('fails when the profile comes back with a different value', async () => {
    mockResult = { data: { analytics_disabled: false }, error: null };

    await expect(saveAnalyticsDisabled(true)).rejects.toThrow('The profile was not updated.');
  });

  it('fails with the Supabase error', async () => {
    const saveError = { message: 'permission denied for table profiles' };
    mockResult = { data: null, error: saveError };

    await expect(saveAnalyticsDisabled(true)).rejects.toBe(saveError);
    expect(mockStore.has('rise.analyticsDisabled.student-a')).toBe(false);
  });

  it("updates this student's copy from their profile", async () => {
    mockResult = { data: { analytics_disabled: true }, error: null };

    await expect(fetchAnalyticsDisabled()).resolves.toBe(true);
    expect(mockEq).toHaveBeenCalledWith('id', 'student-a');
    expect(mockStore.get('rise.analyticsDisabled.student-a')).toBe('true');
  });

  it('keeps the choice on this device only in the testing mode, still per student', async () => {
    mockDevFlags.localPreference = true;

    await saveAnalyticsDisabled(true);

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockStore.get('rise.analyticsDisabled.student-a')).toBe('true');
    await expect(fetchAnalyticsDisabled()).resolves.toBe(true);

    mockUserId = 'student-b';

    await expect(fetchAnalyticsDisabled()).resolves.toBe(false);
  });
});
