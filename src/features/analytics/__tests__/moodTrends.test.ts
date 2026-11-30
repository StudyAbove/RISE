import { scoreCheckIn, summarizeMood } from '../utils/moodTrends';

// Sunday, November 15, 2026, 6 PM; the week began Monday, November 9.
const NOW = new Date(2026, 10, 15, 18, 0);

describe('scoreCheckIn (#29)', () => {
  it('gives 1 for 5 on stressed, tired and anxious and 1 on focused and motivated', () => {
    expect(scoreCheckIn({ stressed: 5, tired: 5, anxious: 5, focused: 1, motivated: 1 })).toBe(1);
  });

  it('gives 10 for 5 on focused and motivated and 1 on stressed, tired and anxious', () => {
    expect(scoreCheckIn({ stressed: 1, tired: 1, anxious: 1, focused: 5, motivated: 5 })).toBe(10);
  });

  it('puts the middle of every slider in the middle of the scale', () => {
    expect(scoreCheckIn({ stressed: 3, tired: 3, anxious: 3, focused: 3, motivated: 3 })).toBe(5.5);
  });

  it('averages only the moods the student rated', () => {
    // Stressed 2 counts as 4 of 5.
    expect(scoreCheckIn({ stressed: 2 })).toBe(7.75);
    // Motivated 4 and tired 4 (2 of 5) average 3 of 5.
    expect(scoreCheckIn({ motivated: 4, tired: 4 })).toBe(5.5);
    expect(scoreCheckIn({})).toBeNull();
  });
});

describe('summarizeMood (#29)', () => {
  const checkIns = [
    { day: new Date(2026, 10, 2), ratings: { stressed: 5 } }, // last week
    { day: new Date(2026, 10, 9), ratings: { focused: 5, motivated: 5 } },
    { day: new Date(2026, 10, 11), ratings: { stressed: 5, tired: 5 } },
    { day: new Date(2026, 10, 12), ratings: {} },
  ];

  it('gives each day of the week one dot, with gaps for days without a check-in', () => {
    const points = summarizeMood('week', NOW, checkIns);

    expect(points.map((point) => point.value)).toEqual([10, null, 1, null, null, null, null]);
    expect(points[0]).toMatchObject({ label: 'Mon', shortLabel: 'M', name: 'Monday' });
  });

  it('gives each day of the month one dot, labeled once a week', () => {
    const points = summarizeMood('month', NOW, checkIns);

    expect(points).toHaveLength(30);
    expect(points[1]).toMatchObject({ name: 'November 2', value: 1 });
    expect(points[8].value).toBe(10);
    expect(points.map((point) => point.label).filter(Boolean)).toEqual([
      'Nov 1',
      'Nov 8',
      'Nov 15',
      'Nov 22',
      'Nov 29',
    ]);
  });

  it('averages the days of each month for Total', () => {
    const points = summarizeMood('total', NOW, checkIns);

    expect(points).toEqual([{ label: 'Nov', shortLabel: 'Nov', name: 'November 2026', value: 4 }]);
  });
});
