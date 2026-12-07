import { averageRatings, NEGATIVE_MOODS, POSITIVE_MOODS, summarizeMood } from '../utils/moodTrends';

// Sunday, November 15, 2026, 6 PM; the week began Monday, November 9.
const NOW = new Date(2026, 10, 15, 18, 0);

describe('averageRatings (#29)', () => {
  it('averages stressed, tired and anxious for the red line', () => {
    expect(averageRatings({ stressed: 5, tired: 2, anxious: 2, focused: 1 }, NEGATIVE_MOODS)).toBe(
      3,
    );
  });

  it('averages focused and motivated for the yellow line', () => {
    expect(averageRatings({ stressed: 5, focused: 2, motivated: 5 }, POSITIVE_MOODS)).toBe(3.5);
  });

  it('averages only the moods the student rated', () => {
    expect(averageRatings({ tired: 4 }, NEGATIVE_MOODS)).toBe(4);
    expect(averageRatings({ tired: 4 }, POSITIVE_MOODS)).toBeNull();
    expect(averageRatings({}, NEGATIVE_MOODS)).toBeNull();
  });
});

describe('summarizeMood (#29)', () => {
  const checkIns = [
    { day: new Date(2026, 10, 2), ratings: { stressed: 5 } }, // last week
    { day: new Date(2026, 10, 9), ratings: { focused: 5, motivated: 4 } },
    {
      day: new Date(2026, 10, 11),
      ratings: { stressed: 5, tired: 3, motivated: 2 },
    },
    { day: new Date(2026, 10, 12), ratings: {} },
  ];

  it('gives each day of the week a point on each line, with gaps for days without ratings', () => {
    const points = summarizeMood('week', NOW, checkIns);

    expect(points.map((point) => point.negative)).toEqual([null, null, 4, null, null, null, null]);
    expect(points.map((point) => point.positive)).toEqual([4.5, null, 2, null, null, null, null]);
    expect(points[0]).toMatchObject({
      label: 'Mon',
      shortLabel: 'M',
      name: 'Monday',
    });
  });

  it('gives each day of the month a point, labeled once a week', () => {
    const points = summarizeMood('month', NOW, checkIns);

    expect(points).toHaveLength(30);
    expect(points[1]).toMatchObject({
      name: 'November 2',
      negative: 5,
      positive: null,
    });
    expect(points[8]).toMatchObject({ negative: null, positive: 4.5 });
    expect(points.map((point) => point.label).filter(Boolean)).toEqual([
      'Nov 1',
      'Nov 8',
      'Nov 15',
      'Nov 22',
      'Nov 29',
    ]);
  });

  it('averages the days of each month for Total, per line', () => {
    const points = summarizeMood('total', NOW, checkIns);

    expect(points).toEqual([
      {
        label: 'Nov',
        shortLabel: 'Nov',
        name: 'November 2026',
        negative: 4.5,
        positive: 3.25,
      },
    ]);
  });
});
