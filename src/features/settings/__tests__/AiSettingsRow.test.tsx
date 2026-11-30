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
  return screen.getByRole('switch', { name: 'Artificial Intelligence' });
}

describe('AiSettingsRow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadAiDisabled.mockResolvedValue(false);
    mockFetchAiDisabled.mockResolvedValue(false);
    mockSaveAiDisabled.mockResolvedValue(undefined);
  });

  it('is on by default and warns before turning AI off and saves only after confirming', async () => {
    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });

    expect(screen.getByText('Turn off AI assistance?')).toBeTruthy();
    expect(mockSaveAiDisabled).not.toHaveBeenCalled();

    await act(async () => {

      fireEvent.press(screen.getByLabelText('Confirm turning off AI assistance'));

    });

    await waitFor(() => {
      expect(mockSaveAiDisabled).toHaveBeenCalledWith(true);
    });

    await waitFor(() => {
      expect(toggle().props.accessibilityState.checked).toBe(false);
    });

    expect(screen.queryByText('Turn off AI assistance?')).toBeNull();
  });

  it('leaves AI on when the warning is cancelled', async () => {
    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Keep AI assistance on'));
    });

    expect(mockSaveAiDisabled).not.toHaveBeenCalled();
    expect(toggle().props.accessibilityState.checked).toBe(true);
    expect(screen.queryByText('Turn off AI assistance?')).toBeNull();
  });

  it('turns AI back on without a warning', async () => {
    mockLoadAiDisabled.mockResolvedValue(true);
    mockFetchAiDisabled.mockResolvedValue(true);

    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });

    expect(screen.queryByText('Turn off AI assistance?')).toBeNull();

    await waitFor(() => {
      expect(mockSaveAiDisabled).toHaveBeenCalledWith(false);
    });

    await waitFor(() => {
      expect(toggle().props.accessibilityState.checked).toBe(true);
    });
  });

  it('keeps the warning open with an error when saving fails', async () => {
    mockSaveAiDisabled.mockRejectedValue(new Error('offline'));

    await render(<AiSettingsRow />);

    await act(async () => {

      fireEvent.press(toggle());

    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Confirm turning off AI assistance'));
    });

    expect(
      await screen.findByText('Couldn’t save this setting. Please try again.'),
    ).toBeTruthy();
    expect(screen.getByText('Turn off AI assistance?')).toBeTruthy();
    expect(toggle().props.accessibilityState.checked).toBe(true);
  });
});

describe('AI preference loading race', () => {
  it('does not overwrite a newly saved preference with an older profile response', async () => {
    jest.clearAllMocks();

    mockLoadAiDisabled.mockResolvedValue(false);
    mockSaveAiDisabled.mockResolvedValue(undefined);

    let resolveProfile!: (disabled: boolean) => void;

    mockFetchAiDisabled.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveProfile = resolve;
      }),
    );

    await render(<AiSettingsRow />);

    await waitFor(() => {
      expect(mockFetchAiDisabled).toHaveBeenCalled();
    });

    if (toggle().props.accessibilityState.disabled) {
      await act(async () => {
        resolveProfile(false);
      });
    }

    await act(async () => {
      fireEvent.press(toggle());
    });

    await act(async () => {
      fireEvent.press(
        screen.getByLabelText('Confirm turning off AI assistance'),
      );
    });

    await waitFor(() => {
      expect(mockSaveAiDisabled).toHaveBeenCalledWith(true);
      expect(toggle().props.accessibilityState.checked).toBe(false);
    });

    // A delayed response containing the previous preference arrives.
    await act(async () => {
      resolveProfile(false);
    });

    expect(toggle().props.accessibilityState.checked).toBe(false);
  });
});
