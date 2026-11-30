import { render, screen } from '@testing-library/react-native';

import type { MoodCheckIn } from '../../../repositories/moodCheckInsRepository';
import { BreakMoodInsight } from '../components/BreakMoodInsight';
import { getBreakMoodCorrelation } from '../utils/breakMoodCorrelation';
import type { BreakRecord } from '../utils/breakSummary';

// Sunday afternoon, after all seven example check-ins.
const now = new Date(2026, 10, 15, 12);
const stressRatings = [1, 2, 3, 4, 5, 4, 3];

function checkIns(ratings = stressRatings): MoodCheckIn[] {
  return ratings.map((stressed, index) => ({
    day: new Date(2026, 10, 9 + index),
    ratings: { stressed },
  }));
}

function breakRecords(minutes = stressRatings): BreakRecord[] {
  return minutes.map((value, index) => ({
    breakType: 'hydrate',
    startedAt: new Date(2026, 10, 9 + index, 9),
    durationSeconds: value * 60,
  }));
}

function calculate(
  records = breakRecords(),
  moods = checkIns(),
) {
  return getBreakMoodCorrelation(
    records.map((record) => ({
      startedAt: record.startedAt.toISOString(),
      durationSeconds: record.durationSeconds,
    })),
    moods,
    now,
  );
}

describe('mood and break patterns (#69)', () => {
  it('does not invent a flag with fewer than seven checked-in days', () => {
    expect(calculate(breakRecords(), checkIns().slice(0, 6))).toMatchObject({
      status: 'unavailable',
      days: 6,
    });
  });

  it('flags a strong positive association as Warning', () => {
    expect(calculate()).toMatchObject({
      status: 'ready',
      days: 7,
      flag: 'Warning',
    });
  });

  it('flags a moderate positive association as Medium', () => {
    expect(calculate(breakRecords([1, 2, 3, 4, 5, 0, 0]))).toMatchObject({
      status: 'ready',
      flag: 'Medium',
    });
  });

  it('describes lower stress on days with more break time', () => {
    const result = calculate(
      breakRecords(stressRatings.map((value) => 6 - value)),
    );

    expect(result).toMatchObject({
      status: 'ready',
      flag: 'Low',
    });
    expect(result.message).toContain('lower stress ratings');
  });

  it('does not calculate a pattern when break time never varies', () => {
    expect(calculate(breakRecords([2, 2, 2, 2, 2, 2, 2]))).toMatchObject({
      status: 'unavailable',
      days: 7,
    });
  });

  it('does not calculate a pattern when stress never varies', () => {
    expect(calculate(breakRecords(), checkIns([3, 3, 3, 3, 3, 3, 3])))
      .toMatchObject({ status: 'unavailable', days: 7 });
  });

  it('does not treat an unset stress rating as zero', () => {
    const moods = checkIns();
    moods[0] = {
      ...moods[0],
      ratings: { focused: 5 },
    };

    expect(calculate(breakRecords(), moods)).toMatchObject({
      status: 'unavailable',
      days: 6,
    });
  });

  it('combines multiple breaks on the same local day', () => {
    const splitRecords = breakRecords().flatMap((record) => [
      { ...record, durationSeconds: record.durationSeconds / 2 },
      { ...record, durationSeconds: record.durationSeconds / 2 },
    ]);

    expect(calculate(splitRecords)).toEqual(calculate());
  });

  it('shows the flag and its explanation without claiming causation', async () => {
    await render(
      <BreakMoodInsight
        period="week"
        now={now}
        sessions={breakRecords()}
        checkIns={checkIns()}
      />,
    );

    expect(screen.getByText('Stress pattern: Warning')).toBeOnTheScreen();
    expect(
      screen.getByText('This pattern does not mean breaks cause stress.'),
    ).toBeOnTheScreen();
  });

  it('excludes check-ins outside the selected week', async () => {
    const previousWeek = checkIns().map((entry) => ({
      ...entry,
      day: new Date(
        entry.day.getFullYear(),
        entry.day.getMonth(),
        entry.day.getDate() - 7,
      ),
    }));

    await render(
      <BreakMoodInsight
        period="week"
        now={now}
        sessions={breakRecords()}
        checkIns={previousWeek}
      />,
    );

    expect(screen.queryByText(/Stress pattern:/)).toBeNull();
    expect(
      screen.getByText(/Based on 0 checked-in days/),
    ).toBeOnTheScreen();
  });

  it('shows an unavailable state when records have not loaded', async () => {
    await render(
      <BreakMoodInsight
        period="week"
        now={now}
        sessions={null}
        checkIns={null}
      />,
    );

    expect(
      screen.getByText('Mood and break records are needed to show this pattern.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Stress pattern:/)).toBeNull();
  });
});