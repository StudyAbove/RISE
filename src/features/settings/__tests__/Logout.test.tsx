import {
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react-native';

import { SettingsScreen } from '../screens/SettingsScreen';

const mockSignOut = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  }),
}));

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
}));

jest.mock('expo-auth-session/providers/google', () => ({
  useAuthRequest: () => [
    {
      redirectUri: 'com.anonymous.rise:/oauthredirect',
    },
    null,
    jest.fn(),
  ],
}));

jest.mock(
  '../../calendar/services/calendarService',
  () => ({
    getAppleCalendarAccess: jest
      .fn()
      .mockResolvedValue('denied'),

    requestAppleCalendarFullAccess: jest
      .fn()
      .mockResolvedValue({
        status: 'denied',
      }),
  }),
);

jest.mock(
  '../../calendar/services/calendarConnectionService',
  () => ({
    getCalendarConnection: jest
      .fn()
      .mockResolvedValue(null),

    saveCalendarConnection: jest.fn(),
  }),
);

jest.mock(
  '../../calendar/services/googleCalendarService',
  () => ({
    getGoogleUserInfo: jest.fn(),

    hasGoogleCalendarAccess: jest.fn(),
  }),
);

jest.mock('../../../lib/supabase', () => ({
  supabase: {
    auth: {
      signOut: () => mockSignOut(),
    },
  },
}));

jest.mock('../../../components/BackButton', () => ({
  BackButton: () => null,
}));

describe('Logout', () => {
  it('requires confirmation before signing the user out', async () => {
    jest.clearAllMocks();

    mockSignOut.mockResolvedValue({
      error: null,
    });

    const {
      getByRole,
      getByText,
      queryByText,
    } = await render(
      <SettingsScreen />,
    );

    // Open logout confirmation
    fireEvent.press(
      getByRole('button', {
        name: 'Logout',
      }),
    );

    await waitFor(() => {
      expect(
        getByText(
          'Are you sure you want to logout?',
        ),
      ).toBeOnTheScreen();
    });

    expect(
      mockSignOut,
    ).not.toHaveBeenCalled();

    // Cancel should close the popup
    fireEvent.press(
      getByRole('button', {
        name: 'Cancel logout',
      }),
    );

    await waitFor(() => {
      expect(
        queryByText(
          'Are you sure you want to logout?',
        ),
      ).not.toBeOnTheScreen();
    });

    expect(
      mockSignOut,
    ).not.toHaveBeenCalled();

    // Open it again
    fireEvent.press(
      getByRole('button', {
        name: 'Logout',
      }),
    );

    await waitFor(() => {
      expect(
        getByText(
          'Are you sure you want to logout?',
        ),
      ).toBeOnTheScreen();
    });

    // Confirm logout
    fireEvent.press(
      getByRole('button', {
        name: 'Confirm logout',
      }),
    );

    await waitFor(() => {
      expect(
        mockSignOut,
      ).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(
        queryByText(
          'Are you sure you want to logout?',
        ),
      ).not.toBeOnTheScreen();
    });
  });
});
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
  }),
}));
describe('Settings layout', () => {
  it('keeps settings actions inside a scrollable area and the header outside', async () => {
    const { getByTestId, getByRole, getByText } = await render(
      <SettingsScreen />,
    );

    const scrollView = getByTestId('settings-scroll-view');

    expect(scrollView).toBeOnTheScreen();
    expect(scrollView.props.horizontal).not.toBe(true);
    expect(scrollView.props.scrollEnabled).not.toBe(false);

    expect(scrollView).toContainElement(
      getByRole('button', { name: 'Logout' }),
    );

    expect(scrollView).toContainElement(
      getByRole('button', { name: 'Replay app tour' }),
    );

    expect(scrollView).toContainElement(
      getByText('Get to know RISE again.'),
    );

    expect(scrollView).not.toContainElement(
      getByRole('header', { name: 'Settings' }),
    );
  });
});
