import type { Assignment } from '../../../../repositories/assignmentsRepository';
import { countCompletedOnTime } from '../completedAssignments';

// Monday, November 9, 2026.
const weekStart = new Date(2026, 10, 9);

function assignment(overrides: Partial<Assignment>): Assignment {
  return {
    id: 'a',
    title: 'Homework',
    description: null,
    dueAt: new Date(2026, 10, 12, 23, 59),
    completed: false,
    completedAt: null,
    source: 'canvas',
    courseName: 'CECS 491B',
    courseCode: 'CECS 491B',
    courseColor: '#83A48F',
    courseTint: '#E9F0E8',
    pointsPossible: 10,
    htmlUrl: null,
    ...overrides,
  } as Assignment;
}

const doneAt = (day: number, hour = 12) => ({ completed: true, completedAt: new Date(2026, 10, day, hour) });

describe('countCompletedOnTime (#28)', () => {
  it('counts work finished by its due date this week', () => {
    expect(countCompletedOnTime([assignment(doneAt(11)), assignment(doneAt(12))], weekStart)).toBe(2);
  });

  it('counts work marked done in RISE, like paper turn-ins', () => {
    expect(
      countCompletedOnTime(
        [
          assignment({ ...doneAt(10), source: 'rise' }),
          assignment({ ...doneAt(10), submissionTypes: ['on_paper'] }),
        ],
        weekStart,
      ),
    ).toBe(2);
  });

  it("doesn't count late work", () => {
    expect(countCompletedOnTime([assignment(doneAt(13))], weekStart)).toBe(0);
  });

  it('counts work with no due date once it is done, since it can’t be late', () => {
    expect(countCompletedOnTime([assignment({ ...doneAt(14), dueAt: null })], weekStart)).toBe(1);
  });

  it("doesn't count unfinished work, or work finished before this week", () => {
    expect(
      countCompletedOnTime(
        [assignment({}), assignment({ ...doneAt(6), dueAt: new Date(2026, 10, 7) })],
        weekStart,
      ),
    ).toBe(0);
  });

  it('skips done work with no recorded date', () => {
    expect(countCompletedOnTime([assignment({ completed: true, completedAt: null })], weekStart)).toBe(0);
  });
});
