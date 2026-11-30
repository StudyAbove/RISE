import { nearestMood, summarizeMood } from '../utils/moodTrends';

const NOW = new Date(2026, 10, 15, 18, 0);

describe('summarizeMood (#29)', () => {
  it('averages each day from Low (0) to Fantastic (3), with gaps for days without check-ins', () => {
    const points = summarizeMood('week', NOW, [
      { mood: 'low', checkedInAt: new Date(2026, 10, 2) }, // last week
      { mood: 'fantastic', checkedInAt: new Date(2026, 10, 9, 8) },
      { mood: 'neutral', checkedInAt: new Date(2026, 10, 9, 20) },
      { mood: 'low', checkedInAt: new Date(2026, 10, 11) },
    ]);

    expect(points.map((point) => point.value)).toEqual([2, null, 0, null, null, null, null]);
    expect(points[0]).toMatchObject({ label: 'Mon', shortLabel: 'M', name: 'Monday' });
  });

  it('rounds an average to the nearest mood', () => {
    expect(nearestMood(0.4)).toBe('low');
    expect(nearestMood(1)).toBe('neutral');
    expect(nearestMood(1.5)).toBe('good');
    expect(nearestMood(2.6)).toBe('fantastic');
  });
});
