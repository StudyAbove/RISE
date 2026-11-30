import Storage from 'expo-sqlite/kv-store';

import {
  flushPendingBreakSessions,
  queueBreakSession,
  type PendingBreakRow,
} from '../pendingBreakSessions';

const mockStore = new Map<string, string>();
const mockUpsert = jest.fn();
let mockUserId: string | null = 'student-a';

jest.mock('../../lib/devFlags', () => ({
  DEV_SKIP_AUTH: false,
}));

jest.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({
        data: {
          session: mockUserId ? { user: { id: mockUserId } } : null,
        },
        error: null,
      })),
    },
    from: jest.fn(() => ({
      upsert: (...args: unknown[]) => mockUpsert(...args),
    })),
  },
}));

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: jest.fn((key: string) => mockStore.get(key) ?? null),
    setItemSync: jest.fn((key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

function row(
  clientId = 'break-1',
  userId = 'student-a',
): PendingBreakRow {
  return {
    user_id: userId,
    client_session_id: clientId,
    assignment_id: 'assignment-a',
    break_type: 'hydrate',
    started_at: '2026-11-28T09:00:00Z',
    ended_at: '2026-11-28T09:00:45Z',
    duration_seconds: 45,
  };
}

function pending(userId = 'student-a'): PendingBreakRow[] {
  return JSON.parse(
    mockStore.get(`rise:pending-breaks:v1:${userId}`) ?? '[]',
  );
}

beforeEach(() => {
  mockStore.clear();
  mockUserId = 'student-a';
  mockUpsert.mockReset();
  mockUpsert.mockResolvedValue({ error: null });

  jest.mocked(Storage.getItemSync).mockReset();
  jest.mocked(Storage.getItemSync).mockImplementation(
    (key: string) => mockStore.get(key) ?? null,
  );

  jest.mocked(Storage.setItemSync).mockImplementation(
    (key, value) => {
      const savedValue =
        typeof value === 'function'
          ? value(mockStore.get(key) ?? null)
          : value;

      mockStore.set(key, savedValue);
    },
  );
});

describe('persistent break retries (#69)', () => {
  it('writes locally without needing a network request', () => {
    queueBreakSession(row());

    expect(pending()).toEqual([row()]);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('does not queue the same session twice', () => {
    queueBreakSession(row());
    queueBreakSession(row());

    expect(pending()).toHaveLength(1);
  });

  it('keeps a failed upload and clears it after a successful retry', async () => {
    queueBreakSession(row());
    mockUpsert.mockResolvedValueOnce({
      error: new Error('Network unavailable'),
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(pending()).toEqual([]);

    expect(mockUpsert).toHaveBeenLastCalledWith(row(), {
      onConflict: 'user_id,client_session_id',
      ignoreDuplicates: true,
    });
  });

  it('retains a record when a request throws or its response is lost', async () => {
    queueBreakSession(row());
    mockUpsert.mockRejectedValueOnce(new Error('Connection lost'));

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(mockUpsert.mock.calls[0][0]).toEqual(
      mockUpsert.mock.calls[1][0],
    );
  });

  it('reads records previously persisted before this upload attempt', async () => {
    mockStore.set(
      'rise:pending-breaks:v1:student-a',
      JSON.stringify([row()]),
    );

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(pending()).toEqual([]);
  });

  it('does not upload another account’s records', async () => {
    queueBreakSession(row());
    mockUserId = 'student-b';

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(pending('student-a')).toEqual([row()]);
  });

  it('keeps records while signed out', async () => {
    queueBreakSession(row());
    mockUserId = null;

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(pending()).toHaveLength(1);
  });

  it('stops uploading if the signed-in account changes', async () => {
    queueBreakSession(row('break-1'));
    queueBreakSession(row('break-2'));

    mockUpsert.mockImplementationOnce(async () => {
      mockUserId = 'student-b';
      return { error: null };
    });

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(pending()).toEqual([row('break-2')]);
  });

  it('preserves a new break queued during an upload', async () => {
    queueBreakSession(row('break-1'));

    mockUpsert.mockImplementationOnce(async () => {
      queueBreakSession(row('break-2'));
      return { error: null };
    });

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(pending()).toEqual([row('break-2')]);
  });

  it('reports local storage failure instead of pretending the break is saved', () => {
    jest.mocked(Storage.setItemSync).mockImplementationOnce(() => {
      throw new Error('Storage unavailable');
    });

    expect(() => queueBreakSession(row())).toThrow('Storage unavailable');
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('keeps the record if removing it locally fails after upload', async () => {
    queueBreakSession(row());

    jest.mocked(Storage.setItemSync).mockImplementationOnce(() => {
      throw new Error('Storage unavailable');
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(pending()).toEqual([]);
  });
});