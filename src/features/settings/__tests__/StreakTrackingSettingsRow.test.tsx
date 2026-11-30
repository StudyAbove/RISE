import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { StreakTrackingSettingsRow } from '../components/StreakTrackingSettingsRow';

const mockStore = new Map<string, string>();
const mockGetSession = jest.fn();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => {
      mockStore.set(key, value);
    },
  },
}));

jest.mock('../../../lib/supabase', () => ({
  supabase: { auth: { getSession: () => mockGetSession() } },
}));

function toggle() {
  return screen.getByRole('switch', { name: 'Streak tracking' });
}

describe('StreakTrackingSettingsRow', () => {
  beforeEach(() => {
    mockStore.clear();
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'student' } } } });
  });

  it('is on by default', async () => {
    await render(<StreakTrackingSettingsRow />);

    await waitFor(() => expect(toggle()).toBeEnabled());
    expect(toggle()).toBeChecked();
  });

  it('turns streak tracking off and saves it', async () => {
    await render(<StreakTrackingSettingsRow />);
    await waitFor(() => expect(toggle()).toBeEnabled());

    await fireEvent.press(toggle());

    expect(toggle()).not.toBeChecked();
    expect(JSON.parse(mockStore.get('rise.streakTracking.student') ?? '{}').enabled).toBe(false);
  });

  it('shows a saved off setting and turns it back on', async () => {
    mockStore.set(
      'rise.streakTracking.student',
      JSON.stringify({ enabled: false, pausedPeriods: [{ start: '2026-11-09T09:00:00.000Z', end: null }] }),
    );

    await render(<StreakTrackingSettingsRow />);
    await waitFor(() => expect(toggle()).toBeEnabled());
    expect(toggle()).not.toBeChecked();

    await fireEvent.press(toggle());

    expect(toggle()).toBeChecked();
    expect(JSON.parse(mockStore.get('rise.streakTracking.student') ?? '{}').enabled).toBe(true);
  });

  it("can't be changed until it knows who is signed in", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });

    await render(<StreakTrackingSettingsRow />);

    expect(toggle()).toBeDisabled();
  });
});
