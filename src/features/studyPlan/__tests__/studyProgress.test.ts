import type { Assignment } from '../../../repositories/assignmentsRepository';
import { getStudyProgress } from '../utils/studyProgress';

// Monday, Nov 9 2026 at noon.
const now = new Date(2026, 10, 9, 12, 0);

function assignment(id: string, overrides: Partial<Assignment>): Assignment {
  return {
    id,
    title: id,
    description: null,
    dueAt: new Date(2026, 10, 11),
    completed: false,
    source: 'canvas',
    courseName: null,
    courseCode: 'EE 381',
    courseColor: '#8FA8F0',
    courseTint: '#E3E9FC',
    pointsPossible: null,
    htmlUrl: null,
    estimatedMinutes: 60,
    kind: 'homework',
    microtasks: [],
    ...overrides,
  };
}

const task = (id: string, completed: boolean, estimatedMinutes = 30) => ({
  id,
  title: id,
  position: 0,
  estimatedMinutes,
  completed,
});

describe('getStudyProgress', () => {
  it('counts completed, in progress, and need to start, like the mockup', () => {
    const halfDone = [task('t1', true), task('t2', false)];

    const progress = getStudyProgress(
      [
        assignment('c1', { completed: true }),
        assignment('c2', { completed: true }),
        assignment('c3', { completed: true }),
        assignment('p1', { microtasks: halfDone }),
        assignment('p2', { microtasks: halfDone }),
        ...['n1', 'n2', 'n3', 'n4', 'n5'].map((id) => assignment(id, {})),
      ],
      now,
    );

    // 3 done (100% each) + 2 halfway (50% each) over 10 = 40%.
    expect(progress).toEqual({
      completed: 3,
      inProgress: 2,
      needToStart: 5,
      total: 10,
      overallPercent: 40,
    });
  });

  it('only counts work that is due soon', () => {
    const progress = getStudyProgress(
      [
        // Unfinished work overdue up to 7 days counts, like on the Study
        // list; older overdue work and finished overdue work don't.
        assignment('overdue', { dueAt: new Date(2026, 10, 5) }),
        assignment('longOverdue', { dueAt: new Date(2026, 10, 1) }),
        assignment('doneOverdue', { dueAt: new Date(2026, 10, 5), completed: true }),
        // A project counts 2 weeks out; homework only 1 week.
        assignment('project', { kind: 'project', dueAt: new Date(2026, 10, 20) }),
        assignment('farHomework', { dueAt: new Date(2026, 10, 20) }),
        assignment('noDate', { dueAt: null }),
      ],
      now,
    );

    expect(progress).toMatchObject({ needToStart: 2, total: 2 });
  });

  it('is empty with nothing due soon', () => {
    expect(getStudyProgress([], now)).toEqual({
      completed: 0,
      inProgress: 0,
      needToStart: 0,
      total: 0,
      overallPercent: 0,
    });
  });
});
