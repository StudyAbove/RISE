import { fireEvent, render, screen } from '@testing-library/react-native';

import { MoodTrendsCard } from '../components/MoodTrendsCard';

const mockNavigate = jest.fn();
const mockGetCheckIns = jest.fn();
// Saturday, November 28, 2026.
const mockNow = new Date(2026, 10, 28, 15, 0);

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useFocusEffect: (effect: () => () => void) => useEffect(effect, [effect]),
    useNavigation: () => ({ navigate: mockNavigate }),
  };
});

jest.mock('../../../hooks/useCurrentDate', () => ({
  useCurrentDate: () => mockNow,
}));

jest.mock('../../../repositories/moodCheckInsRepository', () => ({
  ...jest.requireActual('../../../repositories/moodCheckInsRepository'),
  getCheckIns: (...args: unknown[]) => mockGetCheckIns(...args),
}));

describe('MoodTrendsCard', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockGetCheckIns.mockReset().mockResolvedValue([
      { day: new Date(2026, 10, 24), ratings: { focused: 5, motivated: 5 } },
    ]);
  });

  it("sums up this week's mood and opens the Mood screen", async () => {
    await render(<MoodTrendsCard />);

    // From Monday to today.
    expect(mockGetCheckIns).toHaveBeenCalledWith(new Date(2026, 10, 23), mockNow);

    const card = await screen.findByRole('button', {
      name: 'Mood trends. Mood trend this week: Academic readiness mostly High, from 1 check-in.',
    });
    await fireEvent.press(card);

    expect(mockNavigate).toHaveBeenCalledWith('MoodTrends');
  });

  it('labels the days with one letter, like Figma', async () => {
    await render(<MoodTrendsCard />);
    await screen.findByRole('button', { name: /mostly High/ });

    await fireEvent(screen.getByTestId('mood-trend-plot', { includeHiddenElements: true }), 'layout', {
      nativeEvent: { layout: { width: 280 } },
    });

    // Two T's (Tue, Thu) and two S's (Sat, Sun), and no level labels.
    expect(screen.getAllByText('T', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getAllByText('S', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.queryByText('Neutral', { includeHiddenElements: true })).toBeNull();
  });
});
