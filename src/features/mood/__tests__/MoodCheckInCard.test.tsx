import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { MoodCheckInCard } from '../components/MoodCheckInCard';
import { useMoodCheckIn } from '../hooks/useMoodCheckIn';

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

// Home keeps the check-in's state and passes it to the card.
function Card() {
  return <MoodCheckInCard checkIn={useMoodCheckIn(today)} />;
}

// One slider, for the mood picked in the row above it.
function slider(name: string) {
  return screen.getByRole('adjustable', { name });
}

// A mood in the row, e.g. "Tired, not set" or "Tired, 4 of 5".
function mood(name: string) {
  return screen.getByRole('button', { name: new RegExp(`^${name}, `) });
}

async function rate(name: string, actionName: 'increment' | 'decrement', times = 1) {
  await fireEvent.press(mood(name));
  for (let i = 0; i < times; i += 1) {
    await fireEvent(slider(name), 'accessibilityAction', { nativeEvent: { actionName } });
  }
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
    await render(<Card />);

    await rate('Focused', 'increment');
    await fireEvent.press(button('Check in'));

    expect(
      await screen.findByText('Analytics are off, so your check-in wasn’t saved.'),
    ).toBeTruthy();
    expect(mockSaveCheckIn).not.toHaveBeenCalled();
    expect(screen.queryByText('✓ Saved for today')).toBeNull();
    expect(button('Check in')).toBeDisabled();
  });

  it("starts with nothing set when the student hasn't checked in today", async () => {
    await render(<Card />);

    expect(screen.getByRole('header', { name: 'How are you feeling today?' })).toBeTruthy();
    for (const name of ['Stressed', 'Tired', 'Anxious', 'Focused', 'Motivated']) {
      expect(screen.getByRole('button', { name: `${name}, not set` })).toBeTruthy();
    }
    // The first mood is ready to rate.
    expect(mood('Stressed').props.accessibilityState.selected).toBe(true);
    expect(slider('Stressed').props.accessibilityValue.text).toBe('Not set');
    // Nothing to save yet.
    expect(button('Check in')).toBeDisabled();
    expect(mockGetCheckIn).toHaveBeenCalledWith(today);
  });

  it('saves only the moods the student set', async () => {
    await render(<Card />);

    await rate('Stressed', 'increment', 2);

    expect(slider('Stressed').props.accessibilityValue.text).toBe('2 of 5');
    expect(screen.getByRole('button', { name: 'Stressed, 2 of 5' })).toBeTruthy();

    await fireEvent.press(button('Check in'));

    await waitFor(() => expect(mockSaveCheckIn).toHaveBeenCalledWith(today, { stressed: 2 }));
    // Saved, so it now updates today's check-in, and there's nothing new to save.
    await waitFor(() => expect(button('Update')).toBeDisabled());
  });

  it("shows today's check-in and lets the student change it", async () => {
    mockGetCheckIn.mockResolvedValue({ tired: 4, motivated: 2 });

    await render(<Card />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Tired, 4 of 5' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Motivated, 2 of 5' })).toBeTruthy();
    expect(button('Update')).toBeDisabled();

    await rate('Tired', 'decrement');
    await fireEvent.press(button('Update'));

    await waitFor(() =>
      expect(mockSaveCheckIn).toHaveBeenCalledWith(today, { tired: 3, motivated: 2 }),
    );
  });

  it('snaps a tap on the track to the nearest step', async () => {
    await render(<Card />);
    await fireEvent.press(mood('Focused'));

    await fireEvent(slider('Focused'), 'layout', { nativeEvent: { layout: { width: 200 } } });
    // Three quarters of the way along is 4.
    await fireEvent(slider('Focused'), 'responderGrant', { nativeEvent: { locationX: 150 } });
    expect(slider('Focused').props.accessibilityValue.text).toBe('4 of 5');

    // Past the end still stops at 5.
    await fireEvent(slider('Focused'), 'responderMove', { nativeEvent: { locationX: 260 } });
    expect(slider('Focused').props.accessibilityValue.text).toBe('5 of 5');
  });

  it('tells Home while the slider is dragged, so the carousel holds still', async () => {
    const onSlidingChange = jest.fn();
    function SlidingCard() {
      return <MoodCheckInCard checkIn={useMoodCheckIn(today)} onSlidingChange={onSlidingChange} />;
    }
    await render(<SlidingCard />);

    await fireEvent(slider('Stressed'), 'responderGrant', { nativeEvent: { locationX: 0 } });
    expect(onSlidingChange).toHaveBeenLastCalledWith(true);

    await fireEvent(slider('Stressed'), 'responderRelease');
    expect(onSlidingChange).toHaveBeenLastCalledWith(false);
  });

  describe('after saving (#64)', () => {
    async function checkInStressed() {
      await render(<Card />);
      await rate('Stressed', 'increment');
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

      await rate('Tired', 'increment');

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
