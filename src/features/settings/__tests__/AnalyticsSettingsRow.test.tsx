import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  AnalyticsSettingsRow,
} from '../components/AnalyticsSettingsRow';

const mockLoadAnalyticsDisabled = jest.fn();
const mockFetchAnalyticsDisabled = jest.fn();
const mockSaveAnalyticsDisabled = jest.fn();

jest.mock(
  '../services/analyticsPreferenceService',
  () => ({
    loadAnalyticsDisabled: (...args: unknown[]) => mockLoadAnalyticsDisabled(...args),
    fetchAnalyticsDisabled: (...args: unknown[]) => mockFetchAnalyticsDisabled(...args),
    saveAnalyticsDisabled: (...args: unknown[]) => mockSaveAnalyticsDisabled(...args),
  }),
);

function toggle() {
  return screen.getByRole('switch', { name: 'Analytics' });
}

describe('AnalyticsSettingsRow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadAnalyticsDisabled.mockResolvedValue(false);
    mockFetchAnalyticsDisabled.mockResolvedValue(false);
    mockSaveAnalyticsDisabled.mockResolvedValue(undefined);
  });

  it('is on by default and warns before turning analytics off and saves only after confirming', async () => {
    await render(<AnalyticsSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });

    expect(screen.getByText('Turn off analytics?')).toBeTruthy();
    expect(mockSaveAnalyticsDisabled).not.toHaveBeenCalled();

    await act(async () => {

      fireEvent.press(screen.getByLabelText('Confirm turning off analytics'));

    });

    await waitFor(() => {
      expect(mockSaveAnalyticsDisabled).toHaveBeenCalledWith(true);
    });

    await waitFor(() => {
      expect(toggle().props.accessibilityState.checked).toBe(false);
    });

    expect(screen.queryByText('Turn off analytics?')).toBeNull();
  });

  it('leaves analytics on when the warning is cancelled', async () => {
    await render(<AnalyticsSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Keep analytics on'));
    });

    expect(mockSaveAnalyticsDisabled).not.toHaveBeenCalled();
    expect(toggle().props.accessibilityState.checked).toBe(true);
    expect(screen.queryByText('Turn off analytics?')).toBeNull();
  });

  it('turns analytics back on without a warning', async () => {
    mockLoadAnalyticsDisabled.mockResolvedValue(true);
    mockFetchAnalyticsDisabled.mockResolvedValue(true);

    await render(<AnalyticsSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });

    expect(screen.queryByText('Turn off analytics?')).toBeNull();

    await waitFor(() => {
      expect(mockSaveAnalyticsDisabled).toHaveBeenCalledWith(false);
    });

    await waitFor(() => {
      expect(toggle().props.accessibilityState.checked).toBe(true);
    });
  });

  it('keeps the warning open with an error when saving fails', async () => {
    mockSaveAnalyticsDisabled.mockRejectedValue(new Error('offline'));

    await render(<AnalyticsSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Confirm turning off analytics'));
    });

    expect(
      await screen.findByText('Couldn’t save this setting. Please try again.'),
    ).toBeTruthy();
    expect(screen.getByText('Turn off analytics?')).toBeTruthy();
    expect(toggle().props.accessibilityState.checked).toBe(true);
  });
});
