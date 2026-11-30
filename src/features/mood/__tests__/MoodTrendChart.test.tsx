import { fireEvent, render, screen } from '@testing-library/react-native';

import { MoodTrendChart } from '../components/MoodTrendChart';
import type { MoodTrendPoint } from '../utils/moodTrends';

type Scores = [readiness: number | null, strain: number | null];

function points(scores: Scores[], labels?: string[]): MoodTrendPoint[] {
  return scores.map(([readiness, strain], index) => ({
    start: new Date(2026, 10, 23 + index),
    label: labels?.[index] ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index],
    readiness,
    strain,
  }));
}

// The chart is one image for VoiceOver, so its text is hidden from it.
const hidden = { includeHiddenElements: true };

async function layOut() {
  // The chart draws once it knows how wide it is.
  await fireEvent(screen.getByTestId('mood-trend-plot', hidden), 'layout', {
    nativeEvent: { layout: { width: 240 } },
  });
}

describe('MoodTrendChart', () => {
  it('sums up both lines for VoiceOver', async () => {
    await render(
      <MoodTrendChart
        points={points([
          [5, 1],
          [null, null],
          [4, 2],
          [4.5, 1.5],
        ])}
        checkInCount={3}
        period="this week"
      />,
    );

    // Readiness averages 4.5 (High); strain averages 1.5 (Low).
    expect(
      screen.getByRole('image', {
        name: 'Mood trend this week: Academic readiness mostly High, emotional strain mostly Low, from 3 check-ins.',
      }),
    ).toBeTruthy();
  });

  it('leaves out a line with no points, and says one check-in, not "1 check-ins"', async () => {
    await render(
      <MoodTrendChart points={points([[null, 3]])} checkInCount={1} period="this month" />,
    );

    expect(
      screen.getByRole('image', {
        name: 'Mood trend this month: Emotional strain mostly Mid, from 1 check-in.',
      }),
    ).toBeTruthy();
  });

  it('shows a legend, the levels and a label under each point', async () => {
    await render(
      <MoodTrendChart
        points={points([
          [3, 2],
          [4, null],
          [null, null],
          [null, null],
          [5, 4],
          [null, null],
          [2, 3],
        ])}
        checkInCount={4}
        period="this week"
      />,
    );
    await layOut();

    expect(screen.getByText('Academic readiness', hidden)).toBeTruthy();
    expect(screen.getByText('Emotional strain', hidden)).toBeTruthy();
    for (const level of ['Low', 'Mid', 'High']) {
      expect(screen.getByText(level, hidden)).toBeTruthy();
    }
    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      expect(screen.getByText(day, hidden)).toBeTruthy();
    }
    expect(screen.queryByText('Check in on Home to see your mood here.', hidden)).toBeNull();
  });

  it('leaves out the legend and levels when compact', async () => {
    await render(
      <MoodTrendChart compact points={points([[3, 2]])} checkInCount={1} period="this week" />,
    );

    expect(screen.queryByText('Academic readiness', hidden)).toBeNull();
    expect(screen.queryByText('Mid', hidden)).toBeNull();
  });

  it('skips labels when there are too many to fit', async () => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];

    await render(
      <MoodTrendChart
        points={points(
          months.map((): Scores => [3, 3]),
          months,
        )}
        checkInCount={11}
        period="since your first check-in"
      />,
    );
    await layOut();

    // Every other month, so the 11 labels don't overlap.
    expect(screen.getByText('Jan', hidden)).toBeTruthy();
    expect(screen.queryByText('Feb', hidden)).toBeNull();
    expect(screen.getByText('Mar', hidden)).toBeTruthy();
    expect(screen.getByText('Nov', hidden)).toBeTruthy();
  });

  it('asks the student to check in when there is nothing to show', async () => {
    await render(
      <MoodTrendChart
        points={points([
          [null, null],
          [null, null],
        ])}
        checkInCount={0}
        period="this week"
      />,
    );

    expect(screen.getByText('Check in on Home to see your mood here.', hidden)).toBeTruthy();
    expect(screen.getByRole('image', { name: 'Mood trend: no check-ins this week.' })).toBeTruthy();
  });
});
