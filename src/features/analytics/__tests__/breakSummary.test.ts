import { summarizeBreaks } from '../utils/breakSummary';

// Sunday, November 15, 2026, 6 PM; the week began Monday, November 9.
const NOW = new Date(2026, 10, 15, 18, 0);

function breakAt(startedAt: Date, minutes: number, breakType: string) {
  return { startedAt, durationSeconds: minutes * 60, breakType };
}

const breaks = [
  breakAt(new Date(2026, 9, 20), 15, 'walk'), // last month
  breakAt(new Date(2026, 10, 3), 20, 'stretch'), // last week
  breakAt(new Date(2026, 10, 9), 15, 'walk'),
  breakAt(new Date(2026, 10, 10), 5, 'hydrate'),
  breakAt(new Date(2026, 10, 12), 2, 'breathing'), // not from a focus session
  breakAt(new Date(2026, 10, 13), 15, 'walk'),
];

describe('summarizeBreaks (#29)', () => {
  it('totals the week, compares with last week, and splits by kind', () => {
    const summary = summarizeBreaks('week', NOW, breaks);

    expect(summary.totalSeconds).toBe(35 * 60);
    expect(summary.count).toBe(3);
    expect(summary.change).toEqual({ direction: 'up', text: '+75% from last week' });
    expect(summary.byType).toEqual([
      { breakType: 'walk', label: 'Short Walk', seconds: 30 * 60 },
      { breakType: 'hydrate', label: 'Hydration', seconds: 5 * 60 },
      { breakType: 'stretch', label: 'Stretching', seconds: 0 },
    ]);
  });

  it('counts everything for Total, without a comparison', () => {
    const summary = summarizeBreaks('total', NOW, breaks);

    expect(summary.totalSeconds).toBe(70 * 60);
    expect(summary.count).toBe(5);
    expect(summary.change).toBeNull();
  });

  it('lists every kind of break even with none taken', () => {
    const summary = summarizeBreaks('week', NOW, []);

    expect(summary.byType.map((type) => type.label)).toEqual([
      'Short Walk',
      'Stretching',
      'Hydration',
    ]);
    expect(summary.change).toEqual({ direction: 'same', text: 'Same as last week' });
  });

  it('leaves out breaks that are not from a focus session', () => {
    const summary = summarizeBreaks('week', NOW, [
      breakAt(new Date(2026, 10, 10), 3, 'breathing'),
      breakAt(new Date(2026, 10, 10), 10, 'nap'),
    ]);

    expect(summary.totalSeconds).toBe(0);
    expect(summary.count).toBe(0);
  });
});
