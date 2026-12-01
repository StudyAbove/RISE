import {
  act,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { Alert, Pressable, Text } from 'react-native';

// Like the real library: Google's hook throws without an iOS client ID.
const mockUseAuthRequest = jest.fn(() => {
  throw new Error(
    "Client Id property `iosClientId` must be defined to use Google auth on this platform.",
  );
});

jest.mock('expo-auth-session/providers/google', () => ({
  useAuthRequest: (...args: unknown[]) =>
    (mockUseAuthRequest as (...a: unknown[]) => unknown)(...args),
}));

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
}));

jest.mock('../services/calendarConnectionService', () => ({
  getCalendarConnection: jest.fn(async () => null),
  saveCalendarConnection: jest.fn(),
}));

jest.mock('../services/calendarService', () => ({
  getAppleCalendarAccess: jest.fn(async () => 'none'),
  requestAppleCalendarFullAccess: jest.fn(),
}));

jest.mock('../services/appleCalendarConnectionStateService', () => ({
  clearAppleCalendarConnectionPending: jest.fn(),
  isAppleCalendarConnectionPending: jest.fn(async () => false),
  markAppleCalendarConnectionPending: jest.fn(),
  saveLastAppleCalendarAccess: jest.fn(),
}));

jest.mock('../services/calendarBackgroundSyncService', () => ({
  startAppleCalendarBackgroundSync: jest.fn(),
  startGoogleCalendarBackgroundSync: jest.fn(),
}));

jest.mock('../services/googleCalendarDisconnectService', () => ({
  disconnectGoogleCalendarWithCleanup: jest.fn(),
}));

jest.mock('../services/googleCalendarService', () => ({
  getGoogleUserInfo: jest.fn(),
  hasGoogleCalendarAccess: jest.fn(),
}));

jest.mock('../services/googleTokenService', () => ({
  saveGoogleAccessToken: jest.fn(),
}));

describe('useCalendarConnection without a Google iOS client ID', () => {
  const savedClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

  afterEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = savedClientId;
    jest.restoreAllMocks();
  });

  it('renders without crashing and explains Google Calendar is unavailable', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    // Loaded only now, so the hook module reads the cleared client ID.
    const { useCalendarConnection } =
      require('../hooks/useCalendarConnection') as typeof import('../hooks/useCalendarConnection');

    function Probe() {
      const { connectGoogle } = useCalendarConnection({ onConnected: () => {} });

      return (
        <Pressable accessibilityRole="button" onPress={() => void connectGoogle()}>
          <Text>Connect Google</Text>
        </Pressable>
      );
    }

    await render(<Probe />);

    expect(mockUseAuthRequest).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Connect Google' }));
    });

    expect(alertSpy).toHaveBeenCalledWith(
      'Google Calendar unavailable',
      'The Google Calendar connection has not been configured yet.',
    );
  });
});
