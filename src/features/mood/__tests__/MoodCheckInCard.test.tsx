import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { MoodCheckInCard } from '../components/MoodCheckInCard';

const mockGetCheckIn = jest.fn();
const mockSaveCheckIn = jest.fn();

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  // Run the effect as if Home is open.
  return { useFocusEffect: (effect: () => () => void) => useEffect(effect, [effect]) };
});

jest.mock('../../../repositories/moodCheckInsRepository', () => ({
  ...jest.requireActual('../../../repositories/moodCheckInsRepository'),
  getCheckInForDay: (...args: unknown[]) => mockGetCheckIn(...args),
  saveCheckIn: (...args: unknown[]) => mockSaveCheckIn(...args),
}));

let mockAnalyticsDisabled = false;

jest.mock('../../settings/services/analyticsPreferenceService', () => ({
  loadAnalyticsDisabled: () => mockAnalyticsDisabled,
}));

const today = new Date(2026, 10, 28, 9, 0);

// The labels and "n/5" are hidden from VoiceOver, which reads the slider
// instead, so finding them needs includeHiddenElements.

function slider(name: string) {
  return screen.getByRole('adjustable', { name });
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

describe('MoodCheckInCard', () => {
  beforeEach(() => {
    mockGetCheckIn.mockReset().mockResolvedValue(null);
    mockSaveCheckIn.mockReset().mockResolvedValue(true);
    mockAnalyticsDisabled = false;
  });

  it("doesn't save, and says so, while Analytics is off", async () => {
    mockAnalyticsDisabled = true;
    await render(<MoodCheckInCard today={today} />);

    await fireEvent(slider('Focused'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    await fireEvent.press(button('Check in'));

    expect(
      await screen.findByText('Analytics are off, so your check-in wasn’t saved.'),
    ).toBeTruthy();
    expect(mockSaveCheckIn).not.toHaveBeenCalled();
    expect(screen.queryByText('✓ Saved for today')).toBeNull();
    expect(button('Check in')).toBeDisabled();
  });

  it("starts with nothing set when the student hasn't checked in today", async () => {
    await render(<MoodCheckInCard today={today} />);

    expect(screen.getByRole('header', { name: 'How are you feeling today?' })).toBeTruthy();
    for (const mood of ['Stressed', 'Tired', 'Anxious', 'Focused', 'Motivated']) {
      expect(slider(mood).props.accessibilityValue.text).toBe('Not set');
    }
    expect(screen.getAllByText('–/5', { includeHiddenElements: true })).toHaveLength(5);
    // Nothing to save yet.
    expect(button('Check in')).toBeDisabled();
    expect(mockGetCheckIn).toHaveBeenCalledWith(today);
  });

  it('saves only the moods the student set', async () => {
    await render(<MoodCheckInCard today={today} />);

    await fireEvent(slider('Stressed'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    await fireEvent(slider('Stressed'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });

    expect(slider('Stressed').props.accessibilityValue.text).toBe('2 of 5');
    expect(screen.getByText('2/5', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(button('Check in'));

    await waitFor(() => expect(mockSaveCheckIn).toHaveBeenCalledWith(today, { stressed: 2 }));
    // Saved, so it now updates today's check-in, and there's nothing new to save.
    await waitFor(() => expect(button('Update')).toBeDisabled());
  });

  it("shows today's check-in and lets the student change it", async () => {
    mockGetCheckIn.mockResolvedValue({ tired: 4, motivated: 2 });

    await render(<MoodCheckInCard today={today} />);

    await waitFor(() => expect(screen.getByText('4/5', { includeHiddenElements: true })).toBeTruthy());
    expect(screen.getByText('2/5', { includeHiddenElements: true })).toBeTruthy();
    expect(button('Update')).toBeDisabled();

    await fireEvent(slider('Tired'), 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    });
    await fireEvent.press(button('Update'));

    await waitFor(() =>
      expect(mockSaveCheckIn).toHaveBeenCalledWith(today, { tired: 3, motivated: 2 }),
    );
  });

  it('snaps a tap on the track to the nearest step', async () => {
    await render(<MoodCheckInCard today={today} />);

    await fireEvent(slider('Focused'), 'layout', { nativeEvent: { layout: { width: 200 } } });
    // Three quarters of the way along is 4.
    await fireEvent(slider('Focused'), 'responderGrant', { nativeEvent: { locationX: 150 } });
    expect(slider('Focused').props.accessibilityValue.text).toBe('4 of 5');

    // Past the end still stops at 5.
    await fireEvent(slider('Focused'), 'responderMove', { nativeEvent: { locationX: 260 } });
    expect(slider('Focused').props.accessibilityValue.text).toBe('5 of 5');
  });

  describe('after saving (#64)', () => {
    async function checkInStressed() {
      await render(<MoodCheckInCard today={today} />);
      await fireEvent(slider('Stressed'), 'accessibilityAction', {
        nativeEvent: { actionName: 'increment' },
      });
      await fireEvent.press(button('Check in'));
    }

    it('confirms the check-in was saved', async () => {
      await checkInStressed();

      expect(await screen.findByText('✓ Saved for today')).toBeTruthy();
      expect(screen.queryByText('Couldn’t save your check-in.')).toBeNull();
    });

    it('hides the confirmation once something changes again', async () => {
      await checkInStressed();
      await screen.findByText('✓ Saved for today');

      await fireEvent(slider('Tired'), 'accessibilityAction', {
        nativeEvent: { actionName: 'increment' },
      });

      expect(screen.queryByText('✓ Saved for today')).toBeNull();
    });

    it('shows an error and saves on Try again, keeping what the student set', async () => {
      mockSaveCheckIn.mockRejectedValueOnce(new Error('offline'));

      await checkInStressed();

      expect(await screen.findByText('Couldn’t save your check-in.')).toBeTruthy();
      expect(screen.queryByText('✓ Saved for today')).toBeNull();
      expect(slider('Stressed').props.accessibilityValue.text).toBe('1 of 5');

      await fireEvent.press(button('Try again'));

      expect(await screen.findByText('✓ Saved for today')).toBeTruthy();
      expect(mockSaveCheckIn).toHaveBeenLastCalledWith(today, { stressed: 1 });
      expect(screen.queryByText('Couldn’t save your check-in.')).toBeNull();
    });
  });
});
