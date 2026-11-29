import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  AiSettingsRow,
} from '../components/AiSettingsRow';

const mockLoadAiDisabled = jest.fn();
const mockFetchAiDisabled = jest.fn();
const mockSaveAiDisabled = jest.fn();

jest.mock(
  '../services/aiPreferenceService',
  () => ({
    loadAiDisabled: (...args: unknown[]) => mockLoadAiDisabled(...args),
    fetchAiDisabled: (...args: unknown[]) => mockFetchAiDisabled(...args),
    saveAiDisabled: (...args: unknown[]) => mockSaveAiDisabled(...args),
  }),
);

function toggle() {
  return screen.getByRole('switch', { name: 'Disable AI' });
}

describe('AiSettingsRow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadAiDisabled.mockReturnValue(false);
    mockFetchAiDisabled.mockResolvedValue(false);
    mockSaveAiDisabled.mockResolvedValue(undefined);
  });

  it('warns before turning AI off and saves only after confirming', async () => {
    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });

    expect(screen.getByText('Turn off AI features?')).toBeTruthy();
    expect(mockSaveAiDisabled).not.toHaveBeenCalled();

    await act(async () => {

      fireEvent.press(screen.getByLabelText('Confirm turning off AI features'));

    });

    await waitFor(() => {
      expect(mockSaveAiDisabled).toHaveBeenCalledWith(true);
    });

    await waitFor(() => {
      expect(toggle().props.accessibilityState.checked).toBe(true);
    });

    expect(screen.queryByText('Turn off AI features?')).toBeNull();
  });

  it('leaves AI on when the warning is cancelled', async () => {
    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Keep AI features on'));
    });

    expect(mockSaveAiDisabled).not.toHaveBeenCalled();
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(screen.queryByText('Turn off AI features?')).toBeNull();
  });

  it('turns AI back on without a warning', async () => {
    mockLoadAiDisabled.mockReturnValue(true);
    mockFetchAiDisabled.mockResolvedValue(true);

    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });

    expect(screen.queryByText('Turn off AI features?')).toBeNull();

    await waitFor(() => {
      expect(mockSaveAiDisabled).toHaveBeenCalledWith(false);
    });

    await waitFor(() => {
      expect(toggle().props.accessibilityState.checked).toBe(false);
    });
  });

  it('keeps the warning open with an error when saving fails', async () => {
    mockSaveAiDisabled.mockRejectedValue(new Error('offline'));

    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Confirm turning off AI features'));
    });

    expect(
      await screen.findByText('Couldn’t save this setting. Please try again.'),
    ).toBeTruthy();
    expect(screen.getByText('Turn off AI features?')).toBeTruthy();
    expect(toggle().props.accessibilityState.checked).toBe(false);
  });
});
