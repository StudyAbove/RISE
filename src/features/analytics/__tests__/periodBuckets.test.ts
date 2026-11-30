import { getPeriodBuckets } from '../utils/periodBuckets';

const NOW = new Date(2026, 10, 15, 18, 0);

describe('getPeriodBuckets (#29)', () => {
  it('gives the days of the week from Monday', () => {
    const buckets = getPeriodBuckets('week', NOW);

    expect(buckets.map((bucket) => bucket.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(buckets.map((bucket) => bucket.shortLabel)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(buckets[0].start).toEqual(new Date(2026, 10, 9));
  });

  it('gives the weeks of the month, kept inside the month', () => {
    const buckets = getPeriodBuckets('month', NOW);

    // November 1, 2026 is a Sunday.
    expect(buckets.map((bucket) => bucket.label)).toEqual(['Nov 1', 'Nov 2', 'Nov 9', 'Nov 16', 'Nov 23', 'Nov 30']);
    expect(buckets[0].end).toEqual(new Date(2026, 10, 1, 23, 59, 59, 999));
    expect(buckets[5].end).toEqual(new Date(2026, 10, 30, 23, 59, 59, 999));
    expect(buckets[2].name).toBe('Nov 9 – Nov 15');
  });

  it('gives the months since the first record for Total, up to a year', () => {
    expect(getPeriodBuckets('total', NOW, new Date(2026, 8, 20)).map((bucket) => bucket.label)).toEqual([
      'Sep',
      'Oct',
      'Nov',
    ]);
    expect(getPeriodBuckets('total', NOW, new Date(2024, 0, 1))).toHaveLength(12);
    expect(getPeriodBuckets('total', NOW).map((bucket) => bucket.label)).toEqual(['Nov']);
  });
});
