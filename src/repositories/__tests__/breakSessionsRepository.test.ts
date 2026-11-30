import { recordBreakSession } from '../breakSessionsRepository';

let mockAnalyticsDisabled = false;
const mockQueue = jest.fn();

jest.mock('../../lib/devFlags', () => ({
  DEV_SKIP_AUTH: false,
}));

jest.mock('../../lib/supabase', () => ({
  supabase: {},
}));

jest.mock('../../features/settings/services/analyticsPreferenceService', () => ({
  loadAnalyticsDisabled: async () => mockAnalyticsDisabled,
}));

jest.mock('../pendingBreakSessions', () => ({
  resolveQueueUserId: async () => 'student',
  queueBreakSession: (row: unknown) => mockQueue(row),
  flushPendingBreakSessions: async () => 0,
}));

const startedAt = new Date(2026, 10, 30, 10, 0);

function breakSession() {
  return {
    clientSessionId: 'break-1',
    assignmentId: 'assignment-1',
    breakType: 'walk',
    startedAt,
    endedAt: new Date(startedAt.getTime() + 300_000),
    durationSeconds: 300,
  };
}

beforeEach(() => {
  mockAnalyticsDisabled = false;
  mockQueue.mockReset();
});

describe('recordBreakSession', () => {
  it('saves the break on the phone, then uploads it', async () => {
    await expect(recordBreakSession(breakSession())).resolves.toBe(true);
    expect(mockQueue).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'student', client_session_id: 'break-1', duration_seconds: 300 }),
    );
  });

  it('does not save while Analytics is off (#87)', async () => {
    mockAnalyticsDisabled = true;

    await expect(recordBreakSession(breakSession())).resolves.toBe(false);
    expect(mockQueue).not.toHaveBeenCalled();
  });
});
