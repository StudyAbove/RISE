import type { Assignment } from '../../../repositories/assignmentsRepository';
import { calculateStreak } from '../utils/streak';

// Wednesday, November 11, 2026 at 9 PM, local time.
const now = new Date(2026, 10, 11, 21, 0);

let nextId = 1;

function assignment(overrides: Partial<Assignment>): Assignment {
  return {
    id: `a${nextId++}`,
    title: 'Problem Set',
    description: null,
    dueAt: new Date(2026, 10, 10, 23, 59),
    completed: false,
    completedAt: null,
    source: 'canvas',
    courseName: 'Electrical Engineering',
    courseCode: 'EE 381',
    courseColor: '#8FA8F0',
    courseTint: '#E3E9FC',
    pointsPossible: null,
    htmlUrl: null,
    estimatedMinutes: 60,
    kind: 'homework',
    ...overrides,
  };
}

/** Turned in on November `day` at noon, due that night. */
function onTime(day: number) {
  return assignment({
    completed: true,
    completedAt: new Date(2026, 10, day, 12, 0),
    dueAt: new Date(2026, 10, day, 23, 59),
  });
}

/** Due on November `day` at night and never turned in. */
function missed(day: number) {
  return assignment({ dueAt: new Date(2026, 10, day, 23, 59) });
}

describe('calculateStreak', () => {
  it('is 0 with no activity', () => {
    expect(calculateStreak([], now)).toMatchObject({ current: 0, longest: 0, totalWeeks: 0 });
  });

  it('adds one day for each day with an on-time submission', () => {
    expect(calculateStreak([onTime(8), onTime(9), onTime(10)], now)).toMatchObject({
      current: 3,
      longest: 3,
    });
  });

  it('counts several submissions on the same day once', () => {
    expect(calculateStreak([onTime(10), onTime(10), onTime(10)], now).current).toBe(1);
  });

  it('keeps the streak across days with nothing due or turned in', () => {
    expect(calculateStreak([onTime(2), onTime(10)], now).current).toBe(2);
  });

  it('breaks when an assignment is missed, keeping the longest streak', () => {
    const summary = calculateStreak(
      [
        onTime(5),
        onTime(6),
        onTime(7),
        assignment({ dueAt: new Date(2026, 10, 8, 23, 59) }),
        onTime(9),
        onTime(10),
      ],
      now,
    );

    expect(summary).toMatchObject({ current: 2, longest: 3 });
  });

  describe('longest streak (#8)', () => {
    it('is the best of several past streaks, even when it was in the middle', () => {
      // Streaks of 2 (1st–2nd), 4 (4th–7th), then 2 (9th–10th).
      const summary = calculateStreak(
        [
          onTime(1),
          onTime(2),
          missed(3),
          onTime(4),
          onTime(5),
          onTime(6),
          onTime(7),
          missed(8),
          onTime(9),
          onTime(10),
        ],
        now,
      );

      expect(summary).toMatchObject({ current: 2, longest: 4 });
    });

    it('is the current streak when the current streak is the best so far', () => {
      const summary = calculateStreak(
        [onTime(1), onTime(2), missed(3), onTime(5), onTime(6), onTime(7), onTime(8), onTime(9)],
        now,
      );

      expect(summary).toMatchObject({ current: 5, longest: 5 });
    });

    it('stays after the current streak breaks', () => {
      const summary = calculateStreak([onTime(4), onTime(5), onTime(6), missed(10)], now);

      expect(summary).toMatchObject({ current: 0, longest: 3 });
    });

    it('counts days, not assignments', () => {
      const summary = calculateStreak(
        [onTime(9), onTime(9), onTime(9), onTime(10), missed(10)],
        now,
      );

      expect(summary).toMatchObject({ current: 0, longest: 2 });
    });

    it('is the same no matter what order the assignments load in', () => {
      const assignments = [onTime(1), onTime(2), missed(3), onTime(4), onTime(5), onTime(6)];

      expect(calculateStreak([...assignments].reverse(), now)).toMatchObject({
        current: 3,
        longest: 3,
      });
    });
  });

  it('breaks when an assignment is turned in late', () => {
    const late = assignment({
      completed: true,
      dueAt: new Date(2026, 10, 9, 23, 59),
      completedAt: new Date(2026, 10, 10, 8, 0),
    });

    expect(calculateStreak([onTime(8), late], now).current).toBe(0);
  });

  it("doesn't break for unfinished work that isn't due yet", () => {
    const dueTonight = assignment({ dueAt: new Date(2026, 10, 11, 23, 59) });

    expect(calculateStreak([onTime(10), dueTonight], now).current).toBe(1);
  });

  it("doesn't break for unfinished assignments added in RISE", () => {
    const addedInRise = assignment({ source: 'rise', dueAt: new Date(2026, 10, 10, 23, 59) });

    expect(calculateStreak([onTime(9), onTime(10), addedInRise], now).current).toBe(2);
  });

  describe('work turned in offline (#175)', () => {
    // Due last night and not marked done.
    const notDone = (submissionTypes: string[] | null) =>
      assignment({ dueAt: new Date(2026, 10, 10, 23, 59), submissionTypes });

    it("doesn't break for paper or in-class work that isn't marked done", () => {
      expect(
        calculateStreak([onTime(9), notDone(['on_paper']), notDone(['none'])], now).current,
      ).toBe(1);
    });

    it("doesn't add a day for paper work once it's graded", () => {
      const graded = assignment({ ...onTime(10), submissionTypes: ['on_paper'] });

      expect(calculateStreak([graded], now).current).toBe(0);
    });

    it('still counts work that can also be turned in online', () => {
      expect(
        calculateStreak([onTime(9), notDone(['on_paper', 'online_upload'])], now).current,
      ).toBe(0);
    });

    it('treats unknown or missing submission types as online', () => {
      expect(calculateStreak([onTime(9), notDone([])], now).current).toBe(0);
      expect(calculateStreak([onTime(9), notDone(null)], now).current).toBe(0);
    });
  });

  it('ignores assignments with no due date or no completion date', () => {
    expect(
      calculateStreak(
        [
          onTime(10),
          assignment({ dueAt: null }),
          assignment({ dueAt: null, completed: true, completedAt: new Date(2026, 10, 9) }),
          assignment({ completed: true, completedAt: null }),
        ],
        now,
      ).current,
    ).toBe(1);
  });

  it('counts the weeks, Monday to Sunday, with an on-time submission', () => {
    // Sunday the 1st and Monday the 2nd are in different weeks; the 3rd shares a week with the 2nd.
    expect(calculateStreak([onTime(1), onTime(2), onTime(3), onTime(10)], now).totalWeeks).toBe(3);
  });

  describe('streak resets (#11)', () => {
    // Due on November `day` at night and never turned in.
    const notDone = (day: number) => assignment({ dueAt: new Date(2026, 10, day, 23, 59) });

    it('is 0 when no streak has ended', () => {
      expect(calculateStreak([], now).lastBrokenStreak).toBe(0);
      expect(calculateStreak([onTime(9), onTime(10)], now).lastBrokenStreak).toBe(0);
      // A miss before any streak started doesn't count as one ending.
      expect(calculateStreak([notDone(8), onTime(10)], now).lastBrokenStreak).toBe(0);
    });

    it('remembers how long the streak was when it ended', () => {
      expect(
        calculateStreak([onTime(6), onTime(7), onTime(8), notDone(9)], now),
      ).toMatchObject({ current: 0, lastBrokenStreak: 3 });
    });

    it('keeps the ended streak through a second miss in a row', () => {
      expect(
        calculateStreak([onTime(6), onTime(7), notDone(8), notDone(9)], now).lastBrokenStreak,
      ).toBe(2);
    });

    it('starts a new streak with the next on-time assignment', () => {
      expect(
        calculateStreak([onTime(6), onTime(7), notDone(8), onTime(10)], now),
      ).toMatchObject({ current: 1, lastBrokenStreak: 2 });
    });
  });

  describe('assignments in the current streak (#10)', () => {
    const titles = (assignments: Assignment[]) =>
      calculateStreak(assignments, now).currentAssignments.map(({ assignment: { title } }) => title);

    /** Turned in on November `day` at `hour`, due that night. */
    function turnedIn(title: string, day: number, hour = 12) {
      return assignment({
        title,
        completed: true,
        completedAt: new Date(2026, 10, day, hour, 0),
        dueAt: new Date(2026, 10, day, 23, 59),
      });
    }

    it('lists what kept the streak going, newest first, with when each was turned in', () => {
      const { currentAssignments } = calculateStreak(
        [turnedIn('Lab 1', 9), turnedIn('Quiz 2', 10)],
        now,
      );

      expect(currentAssignments.map(({ assignment, completedAt }) => [assignment.title, completedAt]))
        .toEqual([
          ['Quiz 2', new Date(2026, 10, 10, 12, 0)],
          ['Lab 1', new Date(2026, 10, 9, 12, 0)],
        ]);
    });

    it('leaves out work from before the streak last broke', () => {
      expect(
        titles([
          turnedIn('Old work', 7),
          assignment({ title: 'Missed', dueAt: new Date(2026, 10, 8, 23, 59) }),
          turnedIn('Lab 1', 9),
        ]),
      ).toEqual(['Lab 1']);
    });

    it('includes every assignment turned in on the same day', () => {
      expect(titles([turnedIn('Reading', 10, 9), turnedIn('Lab 1', 10, 15)])).toEqual([
        'Lab 1',
        'Reading',
      ]);
    });

    it('leaves out late work and work with no due date', () => {
      const late = assignment({
        title: 'Late',
        completed: true,
        dueAt: new Date(2026, 10, 9, 23, 59),
        completedAt: new Date(2026, 10, 10, 8, 0),
      });
      const undated = assignment({
        title: 'No due date',
        completed: true,
        completedAt: new Date(2026, 10, 10, 9, 0),
        dueAt: null,
      });

      // The late one breaks the streak, so only work after it counts.
      expect(titles([turnedIn('Before', 9, 9), late, undated, turnedIn('Lab 1', 10, 12)])).toEqual([
        'Lab 1',
      ]);
    });

    it('is empty with no current streak', () => {
      expect(
        titles([turnedIn('Lab 1', 9), assignment({ dueAt: new Date(2026, 10, 10, 23, 59) })]),
      ).toEqual([]);
    });
  });

  describe('while streak tracking is off (#15)', () => {
    const notDone = (day: number) => assignment({ dueAt: new Date(2026, 10, day, 23, 59) });
    // Off from the 8th through the end of the 9th.
    const paused = [{ start: new Date(2026, 10, 8, 0, 0), end: new Date(2026, 10, 9, 23, 59) }];

    it("doesn't break for a miss while tracking was off", () => {
      expect(calculateStreak([onTime(6), onTime(7), notDone(8)], now, paused).current).toBe(2);
    });

    it("doesn't add days for work turned in while tracking was off", () => {
      expect(calculateStreak([onTime(7), onTime(8), onTime(9)], now, paused).current).toBe(1);
    });

    it('picks up where it left off once tracking is back on', () => {
      expect(
        calculateStreak([onTime(6), onTime(7), notDone(9), onTime(10), onTime(11)], now, paused),
      ).toMatchObject({ current: 4, longest: 4 });
    });

    it('counts nothing after tracking was turned off and is still off', () => {
      const stillOff = [{ start: new Date(2026, 10, 9, 0, 0), end: null }];

      expect(
        calculateStreak([onTime(7), onTime(8), notDone(9), onTime(10)], now, stillOff).current,
      ).toBe(2);
    });
  });

  it('marks which days this week, Monday to Sunday, had an on-time submission', () => {
    const { week } = calculateStreak([onTime(8), onTime(9), onTime(11)], now);

    expect(week.map(({ date }) => date.getDate())).toEqual([9, 10, 11, 12, 13, 14, 15]);
    expect(week.map(({ submittedOnTime }) => submittedOnTime)).toEqual([
      true,
      false,
      true,
      false,
      false,
      false,
      false,
    ]);
  });
});
