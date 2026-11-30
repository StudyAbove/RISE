import type { MoodCheckIn, MoodRatings } from '../../../repositories/moodCheckInsRepository';
import {
  getChartHeight,
  getLineScore,
  getMoodAverages,
  getMoodLevel,
  getMoodTrend,
  getRangeStart,
} from '../utils/moodTrends';

// Saturday, November 28, 2026. November 1 that year is a Sunday.
const now = new Date(2026, 10, 28, 15, 0);

function checkIn(month: number, date: number, ratings: MoodRatings, year = 2026): MoodCheckIn {
  return { day: new Date(year, month, date), ratings };
}

/** [label, readiness, strain] for each point. */
function scores(checkIns: MoodCheckIn[], range: 'week' | 'month' | 'allTime') {
  return getMoodTrend(checkIns, range, now).points.map(({ label, readiness, strain }) => [
    label,
    readiness,
    strain,
  ]);
}

describe('getLineScore', () => {
  it('averages focused and motivated for academic readiness', () => {
    expect(getLineScore({ focused: 4, motivated: 2, stressed: 5 }, 'readiness')).toBe(3);
  });

  it('averages stressed, tired and anxious for emotional strain', () => {
    // Nothing is flipped: a lot of stress is high strain.
    expect(getLineScore({ stressed: 5, tired: 4, anxious: 3, focused: 1 }, 'strain')).toBe(4);
  });

  it("uses only the moods that were set, and is empty when none of the line's were", () => {
    expect(getLineScore({ anxious: 2 }, 'strain')).toBe(2);
    expect(getLineScore({ anxious: 2 }, 'readiness')).toBeNull();
    expect(getLineScore({}, 'strain')).toBeNull();
  });
});

describe('getRangeStart', () => {
  it('starts the week on Monday and the month on the 1st', () => {
    expect(getRangeStart('week', now)).toEqual(new Date(2026, 10, 23));
    expect(getRangeStart('month', now)).toEqual(new Date(2026, 10, 1));
  });

  it('has no start for All Time, so it begins at the first check-in', () => {
    expect(getRangeStart('allTime', now)).toBeNull();
  });
});

describe('getMoodTrend', () => {
  describe('Week', () => {
    it('has a point for each day Monday to Sunday, empty when there was no check-in', () => {
      const checkIns = [
        checkIn(10, 23, { focused: 4 }), // Mon
        checkIn(10, 25, { stressed: 5, tired: 3, motivated: 3 }), // Wed
        checkIn(10, 28, { tired: 2 }), // Sat (today)
      ];

      expect(scores(checkIns, 'week')).toEqual([
        // A day with only readiness moods has no strain point.
        ['Mon', 4, null],
        ['Tue', null, null],
        ['Wed', 3, 4],
        ['Thu', null, null],
        ['Fri', null, null],
        ['Sat', null, 2],
        // Tomorrow hasn't happened yet.
        ['Sun', null, null],
      ]);
    });

    it('ignores check-ins from last week', () => {
      const trend = getMoodTrend([checkIn(10, 22, { focused: 5 })], 'week', now);

      expect(trend.points.every(({ readiness }) => readiness === null)).toBe(true);
      expect(trend.checkInCount).toBe(0);
      expect(trend.averages).toEqual({});
    });
  });

  describe('Month', () => {
    it("averages each week, counting only this month's days", () => {
      const checkIns = [
        checkIn(10, 1, { focused: 2 }), // Sun, in the week that started Oct 26
        checkIn(10, 3, { focused: 4, anxious: 1 }),
        checkIn(10, 5, { focused: 5, anxious: 4 }), // same week
        checkIn(10, 24, { motivated: 3 }),
      ];

      expect(scores(checkIns, 'month')).toEqual([
        // The first week starts in October, so it's labeled Nov 1.
        ['Nov 1', 2, null],
        ['Nov 2', 4.5, 2.5],
        ['Nov 9', null, null],
        ['Nov 16', null, null],
        ['Nov 23', 3, null],
        ['Nov 30', null, null],
      ]);
    });

    it("leaves out October's days from the first week", () => {
      const trend = getMoodTrend([checkIn(9, 30, { focused: 5 })], 'month', now);

      expect(trend.points[0].readiness).toBeNull();
      expect(trend.checkInCount).toBe(0);
    });
  });

  describe('All Time', () => {
    it('averages each month from the first check-in to now', () => {
      const checkIns = [
        checkIn(8, 15, { focused: 3, stressed: 2 }),
        checkIn(8, 20, { focused: 5, stressed: 4 }),
        checkIn(10, 2, { anxious: 4 }),
      ];

      expect(scores(checkIns, 'allTime')).toEqual([
        ['Sep', 4, 3],
        // A month without check-ins is a gap, not a low point.
        ['Oct', null, null],
        ['Nov', null, 4],
      ]);
    });

    it('adds the year once it covers more than one', () => {
      const trend = getMoodTrend([checkIn(11, 30, { focused: 3 }, 2025)], 'allTime', now);

      expect(trend.points[0].label).toBe("Dec '25");
      expect(trend.points.at(-1)?.label).toBe("Nov '26");
      expect(trend.points).toHaveLength(12);
    });

    it('has no points before the first check-in', () => {
      expect(getMoodTrend([], 'allTime', now)).toEqual({
        points: [],
        averages: {},
        checkInCount: 0,
      });
    });
  });
});

describe('getMoodAverages', () => {
  it('averages each emotion over the days it was set, to one decimal', () => {
    const checkIns = [
      checkIn(10, 23, { stressed: 4, focused: 2 }),
      checkIn(10, 24, { stressed: 3 }),
      checkIn(10, 25, { stressed: 3, motivated: 5 }),
    ];

    // Stressed is (4 + 3 + 3) / 3 = 3.33…; moods never set are left out.
    expect(getMoodAverages(checkIns)).toEqual({ stressed: 3.3, focused: 2, motivated: 5 });
  });
});

describe('chart levels', () => {
  it('spreads 1 to 5 evenly, with Low at the bottom, Mid at 3 and High at the top', () => {
    expect(getChartHeight(1)).toBe(0);
    expect(getChartHeight(2)).toBe(0.25);
    expect(getChartHeight(3)).toBe(0.5);
    expect(getChartHeight(5)).toBe(1);
  });

  it('describes a score by its nearest level', () => {
    expect(getMoodLevel(1.9)).toBe('Low');
    expect(getMoodLevel(2.5)).toBe('Mid');
    expect(getMoodLevel(3.9)).toBe('Mid');
    // Halfway between rounds up.
    expect(getMoodLevel(4)).toBe('High');
  });
});
