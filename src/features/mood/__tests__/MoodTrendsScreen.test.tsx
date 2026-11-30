import { fireEvent, render, screen } from '@testing-library/react-native';

import { MoodTrendsScreen } from '../screens/MoodTrendsScreen';

const mockGetCheckIns = jest.fn();
// Saturday, November 28, 2026.
const mockNow = new Date(2026, 10, 28, 15, 0);

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    // Run the effect as if the screen is open.
    useFocusEffect: (effect: () => () => void) => useEffect(effect, [effect]),
    useNavigation: () => ({ goBack: jest.fn() }),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../../../hooks/useCurrentDate', () => ({
  useCurrentDate: () => mockNow,
}));

jest.mock('../../../repositories/moodCheckInsRepository', () => ({
  ...jest.requireActual('../../../repositories/moodCheckInsRepository'),
  getCheckIns: (...args: unknown[]) => mockGetCheckIns(...args),
}));

const thisWeek = [
  { day: new Date(2026, 10, 23), ratings: { stressed: 4, focused: 4 } },
  { day: new Date(2026, 10, 25), ratings: { stressed: 2, motivated: 5 } },
];

describe('MoodTrendsScreen', () => {
  beforeEach(() => {
    mockGetCheckIns.mockReset().mockResolvedValue(thisWeek);
  });

  it("starts on this week's check-ins", async () => {
    await render(<MoodTrendsScreen />);

    expect(screen.getByRole('header', { name: 'Mood' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Week' })).toBeSelected();
    // From Monday to today.
    expect(mockGetCheckIns).toHaveBeenCalledWith(new Date(2026, 10, 23), mockNow);

    // Readiness: Mon 4, Wed 5, so High. Strain: Mon 4, Wed 2, so Mid.
    expect(
      await screen.findByRole('image', {
        name: 'Mood trend this week: Academic readiness mostly High, emotional strain mostly Mid, from 2 check-ins.',
      }),
    ).toBeTruthy();
  });

  it('shows each emotion’s average', async () => {
    await render(<MoodTrendsScreen />);

    expect(await screen.findByText('Out of 5, this week · 2 check-ins')).toBeTruthy();
    expect(screen.getByLabelText('Stressed: 3 out of 5')).toBeTruthy();
    expect(screen.getByLabelText('Motivated: 5 out of 5')).toBeTruthy();
    // Never rated this week.
    expect(screen.getByLabelText('Tired: no ratings')).toBeTruthy();
  });

  it('loads the month and all time when picked', async () => {
    await render(<MoodTrendsScreen />);
    await screen.findByText('Averages');

    await fireEvent.press(screen.getByRole('tab', { name: 'Month' }));
    expect(mockGetCheckIns).toHaveBeenLastCalledWith(new Date(2026, 10, 1), mockNow);
    expect(await screen.findByText('Out of 5, this month · 2 check-ins')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Month' })).toBeSelected();

    await fireEvent.press(screen.getByRole('tab', { name: 'All Time' }));
    // No start day, so it begins at the first check-in.
    expect(mockGetCheckIns).toHaveBeenLastCalledWith(null, mockNow);
    expect(
      await screen.findByText('Out of 5, since your first check-in · 2 check-ins'),
    ).toBeTruthy();
  });

  it('asks the student to check in when there are none yet', async () => {
    mockGetCheckIns.mockResolvedValue([]);

    await render(<MoodTrendsScreen />);

    expect(
      await screen.findByText('Check in on Home to see your mood here.', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(screen.getByText('Out of 5, this week')).toBeTruthy();
  });

  it('offers to try again when loading fails', async () => {
    mockGetCheckIns.mockRejectedValueOnce(new Error('offline'));
    jest.spyOn(console, 'log').mockImplementation(() => {});

    await render(<MoodTrendsScreen />);

    expect(await screen.findByText('Couldn’t load your check-ins.')).toBeTruthy();
    expect(screen.queryByText('Averages')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Averages')).toBeTruthy();
    expect(mockGetCheckIns).toHaveBeenCalledTimes(2);
  });
});
