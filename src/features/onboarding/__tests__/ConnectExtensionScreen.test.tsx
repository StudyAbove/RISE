import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ConnectExtensionScreen } from '../screens/ConnectExtensionScreen';

const mockNavigate = jest.fn();
const mockCreateCode = jest.fn();
const mockFetchConnection = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../../../repositories/canvasRepository', () => ({
  createExtensionPairingCode: () => mockCreateCode(),
  fetchCanvasConnection: () => mockFetchConnection(),
}));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 6, 15, 0) });
  mockNavigate.mockReset();
  mockCreateCode.mockReset().mockResolvedValue({ code: '482913', expiresAt: new Date(2026, 11, 6, 15, 10) });
  mockFetchConnection.mockReset().mockResolvedValue({ lastSyncedAt: null, lastSyncStatus: null });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('ConnectExtensionScreen', () => {
  it('shows the code to type into the extension, and continues to the calendar step', async () => {
    await render(<ConnectExtensionScreen />);

    expect(await screen.findByText('482 913')).toBeOnTheScreen();
    expect(screen.getByLabelText('Connection code 4 8 2 9 1 3')).toBeOnTheScreen();
    expect(screen.getByText(/Expires in/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Step 5 of 7')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(mockNavigate).toHaveBeenCalledWith('ConnectCalendar');
  });

  it('says when the extension has connected', async () => {
    await render(<ConnectExtensionScreen />);
    await screen.findByText('482 913');

    mockFetchConnection.mockResolvedValue({ lastSyncedAt: new Date(), lastSyncStatus: 'success' });
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });

    expect(await screen.findByText('Connected! Your classes are syncing.')).toBeOnTheScreen();
  });

  it('offers a new code once it expires', async () => {
    await render(<ConnectExtensionScreen />);
    await screen.findByText('482 913');

    await act(async () => {
      jest.advanceTimersByTime(11 * 60 * 1000);
    });

    expect(screen.getByText('This code expired.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Get a new code' }));
    expect(mockCreateCode).toHaveBeenCalledTimes(2);
  });

  it('can be skipped and done later in Settings', async () => {
    await render(<ConnectExtensionScreen />);

    expect(await screen.findByText('You can also connect later in Settings → Canvas.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(mockNavigate).toHaveBeenCalledWith('ConnectCalendar');
  });
});
