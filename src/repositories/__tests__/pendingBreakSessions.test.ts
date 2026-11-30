import {
  AuthApiError,
  AuthRetryableFetchError,
} from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';

import { recordBreakSession } from '../breakSessionsRepository';
import {
  flushPendingBreakSessions,
  queueBreakSession,
  type PendingBreakRow,
} from '../pendingBreakSessions';

const mockStore = new Map<string, string>();
const mockUpsert = jest.fn();
const mockAssignmentLookup = jest.fn();
let mockUserId: string | null = 'student-a';
let mockAuthError: unknown = null;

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
        error: mockAuthError,
      })),
    },
    from: jest.fn(() => ({
      upsert: (...args: unknown[]) => mockUpsert(...args),
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: () => mockAssignmentLookup(),
          }),
        }),
      }),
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
    removeItemSync: jest.fn((key: string) => mockStore.delete(key)),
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

const LAST_USER_KEY = 'rise:pending-breaks:last-user:v1';

beforeEach(() => {
  mockStore.clear();
  // The signed-in account has already been confirmed online once.
  mockStore.set(LAST_USER_KEY, 'student-a');
  mockUserId = 'student-a';
  mockAuthError = null;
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
describe('permanently rejected breaks', () => {
  beforeEach(() => {
    mockAssignmentLookup.mockReset();
    mockAssignmentLookup.mockResolvedValue({
      data: null,
      error: null,
    });
  });

  function rejected() {
    return JSON.parse(
      mockStore.get('rise:rejected-breaks:v1:student-a') ?? '[]',
    );
  }

  it('preserves a permanently rejected break and uploads the next valid one', async () => {
    queueBreakSession(row('invalid-break'));
    queueBreakSession(row('valid-break'));

    mockUpsert.mockResolvedValueOnce({
      error: { code: '23503', message: 'Foreign key violation' },
    });

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(mockUpsert).toHaveBeenCalledTimes(2);
    expect(mockUpsert.mock.calls[1][0].client_session_id)
      .toBe('valid-break');
    expect(pending()).toEqual([]);
    expect(rejected()).toEqual([
      expect.objectContaining({
        row: row('invalid-break'),
        reason: '23503',
      }),
    ]);

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(mockUpsert).toHaveBeenCalledTimes(2);
    expect(rejected()).toHaveLength(1);
  });

  it('handles a deleted assignment rejected by the ownership policy', async () => {
    queueBreakSession(row('deleted-assignment-break'));
    queueBreakSession(row('valid-break'));

    mockUpsert.mockResolvedValueOnce({
      error: { code: '42501', message: 'Policy rejected the row' },
    });

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(mockAssignmentLookup).toHaveBeenCalledTimes(1);
    expect(pending()).toEqual([]);
    expect(rejected()[0]).toMatchObject({
      row: row('deleted-assignment-break'),
      reason: 'assignment_unavailable',
    });
    expect(mockUpsert.mock.calls[1][0].client_session_id)
      .toBe('valid-break');
  });

  it('keeps permission failures retryable when the assignment still exists', async () => {
    queueBreakSession(row());
    mockAssignmentLookup.mockResolvedValueOnce({
      data: { id: 'assignment-a' },
      error: null,
    });
    mockUpsert.mockResolvedValueOnce({
      error: { code: '42501' },
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);
    expect(rejected()).toEqual([]);
  });

  it('does not assume an assignment is deleted when its lookup fails', async () => {
    queueBreakSession(row());
    mockAssignmentLookup.mockResolvedValueOnce({
      data: null,
      error: new Error('Network unavailable'),
    });
    mockUpsert.mockResolvedValueOnce({
      error: { code: '42501' },
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);
    expect(rejected()).toEqual([]);
  });

  it('keeps temporary failures in pending instead of marking them rejected', async () => {
    queueBreakSession(row('break-1'));
    queueBreakSession(row('break-2'));
    mockUpsert.mockResolvedValueOnce({
      error: { code: '08006', message: 'Connection failure' },
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toHaveLength(2);
    expect(rejected()).toEqual([]);

    expect(await flushPendingBreakSessions()).toBe(2);
    expect(pending()).toEqual([]);
  });

  it('does not remove a rejected record if preserving it locally fails', async () => {
    queueBreakSession(row('invalid-break'));
    queueBreakSession(row('valid-break'));
    mockUpsert.mockResolvedValueOnce({
      error: { code: '23514' },
    });

    jest.mocked(Storage.setItemSync).mockImplementationOnce(() => {
      throw new Error('Storage unavailable');
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([
      row('invalid-break'),
      row('valid-break'),
    ]);
    expect(rejected()).toEqual([]);
  });
});
describe('permanent rejections vs temporary connection failures', () => {
  beforeEach(() => {
    mockAssignmentLookup.mockReset();
    mockAssignmentLookup.mockResolvedValue({ data: null, error: null });
  });

  function rejected(): { row: PendingBreakRow; reason: string }[] {
    return JSON.parse(
      mockStore.get('rise:rejected-breaks:v1:student-a') ?? '[]',
    );
  }

  function ids(rows: PendingBreakRow[]): string[] {
    return rows.map((saved) => saved.client_session_id);
  }

  it.each(['23503', '23514', '23502', '22P02', '22007', '22008', '22003'])(
    'moves a record rejected with %s out of pending and into rejected',
    async (code) => {
      queueBreakSession(row());
      mockUpsert.mockResolvedValueOnce({ error: { code } });

      expect(await flushPendingBreakSessions()).toBe(0);
      expect(pending()).toEqual([]);
      expect(rejected()).toEqual([
        expect.objectContaining({ row: row(), reason: code }),
      ]);
    },
  );

  it.each([
    ['connection failure', { code: '08006', message: 'Connection failure' }],
    ['unable to connect', { code: '08001' }],
    ['server shutting down', { code: '57P01' }],
    ['serialization conflict', { code: '40001' }],
    ['expired JWT', { code: 'PGRST301', message: 'JWT expired' }],
    ['fetch error with no code', new TypeError('Network request failed')],
    ['empty code', { code: '', message: 'Unknown' }],
    ['non-string code', { code: 23503 }],
  ])(
    'keeps a %s in pending without marking it rejected',
    async (_label, error) => {
      queueBreakSession(row());
      mockUpsert.mockResolvedValueOnce({ error });

      expect(await flushPendingBreakSessions()).toBe(0);
      expect(pending()).toEqual([row()]);
      expect(rejected()).toEqual([]);
      expect(mockAssignmentLookup).not.toHaveBeenCalled();
    },
  );

  it('treats a thrown request as temporary even if it carries a permanent code', async () => {
    queueBreakSession(row());
    mockUpsert.mockRejectedValueOnce(
      Object.assign(new Error('Response lost'), { code: '23503' }),
    );

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);
    expect(rejected()).toEqual([]);
  });

  it('skips past permanent rejections but stops at a temporary failure in one flush', async () => {
    queueBreakSession(row('permanent'));
    queueBreakSession(row('valid-1'));
    queueBreakSession(row('temporary'));
    queueBreakSession(row('valid-2'));

    mockUpsert
      .mockResolvedValueOnce({ error: { code: '23503' } })
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code: '08006' } });

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(mockUpsert).toHaveBeenCalledTimes(3);
    expect(ids(pending())).toEqual(['temporary', 'valid-2']);
    expect(ids(rejected().map((entry) => entry.row))).toEqual(['permanent']);

    // Once the connection recovers, the temporary failure uploads and the
    // permanent rejection is never retried.
    expect(await flushPendingBreakSessions()).toBe(2);
    expect(ids(mockUpsert.mock.calls.slice(3).map((call) => call[0])))
      .toEqual(['temporary', 'valid-2']);
    expect(pending()).toEqual([]);
    expect(rejected()).toHaveLength(1);
  });

  it('does not classify records queued behind a temporary failure', async () => {
    queueBreakSession(row('temporary'));
    queueBreakSession(row('permanent'));

    mockUpsert.mockResolvedValueOnce({ error: { code: '08006' } });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(ids(pending())).toEqual(['temporary', 'permanent']);
    expect(rejected()).toEqual([]);

    mockUpsert
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code: '23514' } });

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(pending()).toEqual([]);
    expect(rejected()).toEqual([
      expect.objectContaining({ row: row('permanent'), reason: '23514' }),
    ]);
  });

  it('keeps a policy rejection retryable if the assignment lookup throws', async () => {
    queueBreakSession(row());
    mockUpsert.mockResolvedValueOnce({ error: { code: '42501' } });
    mockAssignmentLookup.mockRejectedValueOnce(new Error('Connection lost'));

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);
    expect(rejected()).toEqual([]);
  });

  it('keeps a policy rejection retryable if the account changes during the lookup', async () => {
    queueBreakSession(row());
    mockUpsert.mockResolvedValueOnce({ error: { code: '42501' } });
    mockAssignmentLookup.mockImplementationOnce(async () => {
      // An empty result here could be caused by the wrong account, not a
      // deleted assignment.
      mockUserId = 'student-b';
      return { data: null, error: null };
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending('student-a')).toEqual([row()]);
    expect(rejected()).toEqual([]);
  });

  it('keeps a policy rejection retryable if the session has expired', async () => {
    queueBreakSession(row());
    mockUpsert.mockResolvedValueOnce({ error: { code: '42501' } });
    mockAssignmentLookup.mockImplementationOnce(async () => {
      mockUserId = null;
      return { data: null, error: null };
    });

    expect(await flushPendingBreakSessions()).toBe(0);
    expect(pending()).toEqual([row()]);
    expect(rejected()).toEqual([]);
  });
});

describe('saving breaks without service after the login token expires', () => {
  function recordBreak(clientSessionId = 'offline-break') {
    return recordBreakSession({
      clientSessionId,
      assignmentId: 'assignment-a',
      breakType: 'hydrate',
      startedAt: new Date('2026-11-28T09:00:00Z'),
      endedAt: new Date('2026-11-28T09:00:45Z'),
      durationSeconds: 45,
    });
  }

  // What Supabase returns when the token has expired and cannot renew.
  function goOfflineWithExpiredToken() {
    mockUserId = null;
    mockAuthError = new AuthRetryableFetchError('Failed to fetch', 0);
  }

  function reconnect(userId = 'student-a') {
    mockUserId = userId;
    mockAuthError = null;
  }

  it('saves the break locally and uploads it once service returns', async () => {
    goOfflineWithExpiredToken();

    expect(await recordBreak()).toBe(true);
    expect(await flushPendingBreakSessions()).toBe(0);
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(pending()).toEqual([
      expect.objectContaining({
        user_id: 'student-a',
        client_session_id: 'offline-break',
        duration_seconds: 45,
      }),
    ]);

    reconnect();

    expect(await flushPendingBreakSessions()).toBe(1);
    expect(pending()).toEqual([]);
  });

  it('keeps every break from a long offline stretch', async () => {
    goOfflineWithExpiredToken();

    await recordBreak('break-1');
    await recordBreak('break-2');
    await recordBreak('break-3');

    expect(pending()).toHaveLength(3);

    reconnect();

    expect(await flushPendingBreakSessions()).toBe(3);
  });

  it('does not save a break when the student is signed out', async () => {
    mockUserId = null;

    expect(await recordBreak()).toBe(false);
    expect(pending()).toEqual([]);
    expect(mockStore.has(LAST_USER_KEY)).toBe(false);
  });

  it('does not save under the old account after signing out, even offline', async () => {
    mockUserId = null;
    await recordBreak('signed-out');

    goOfflineWithExpiredToken();

    expect(await recordBreak('later-offline')).toBe(false);
    expect(pending()).toEqual([]);
  });

  it('does not save a break when the login has been refused', async () => {
    mockUserId = null;
    mockAuthError = new AuthApiError(
      'Invalid Refresh Token',
      400,
      'refresh_token_not_found',
    );

    await expect(recordBreak()).rejects.toThrow('Invalid Refresh Token');
    expect(pending()).toEqual([]);
    expect(mockStore.has(LAST_USER_KEY)).toBe(false);
  });

  it('does not guess an account that was never confirmed online', async () => {
    mockStore.delete(LAST_USER_KEY);
    goOfflineWithExpiredToken();

    expect(await recordBreak()).toBe(false);
    expect(pending()).toEqual([]);
  });

  it('saves offline breaks under the account that signed in most recently', async () => {
    reconnect('student-b');
    await flushPendingBreakSessions();

    goOfflineWithExpiredToken();
    await recordBreak();

    expect(pending('student-a')).toEqual([]);
    expect(pending('student-b')).toEqual([
      expect.objectContaining({ client_session_id: 'offline-break' }),
    ]);
  });

  it('still saves the break if remembering the account fails', async () => {
    mockStore.delete(LAST_USER_KEY);

    jest.mocked(Storage.setItemSync).mockImplementationOnce(() => {
      throw new Error('Storage unavailable');
    });

    expect(await recordBreak()).toBe(true);
    expect(pending()).toEqual([
      expect.objectContaining({ client_session_id: 'offline-break' }),
    ]);
  });
});
