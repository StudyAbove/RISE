import type { Assignment } from '../../../repositories/assignmentsRepository';
import { getImpactCandidates, shouldRankWithAi } from '../utils/mostImpactful';

const now = new Date(2026, 10, 9, 12, 0);

function assignment(id: string, overrides: Partial<Assignment>): Assignment {
  return {
    id,
    title: id,
    description: null,
    dueAt: null,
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
    ...overrides,
  };
}

const ids = (assignments: Assignment[]) => assignments.map((a) => a.id);

describe('getImpactCandidates', () => {
  it('keeps unfinished due-soon work, overdue first then soonest due', () => {
    const candidates = getImpactCandidates(
      [
        assignment('project', { kind: 'project', dueAt: new Date(2026, 10, 20) }),
        assignment('overdue', { dueAt: new Date(2026, 10, 8) }),
        assignment('done', { dueAt: new Date(2026, 10, 10), completed: true }),
        assignment('tomorrow', { dueAt: new Date(2026, 10, 10) }),
        assignment('farHomework', { dueAt: new Date(2026, 10, 20) }),
        assignment('noDate', {}),
      ],
      now,
    );

    expect(ids(candidates)).toEqual(['overdue', 'tomorrow', 'project']);
  });

  it('sends at most 25', () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      assignment(`a${i}`, { dueAt: new Date(2026, 10, 10, i % 24) }),
    );

    expect(getImpactCandidates(many, now)).toHaveLength(25);
  });
});

describe('shouldRankWithAi', () => {
  it('asks the backend to rank from 2 assignments', () => {
    const due = (id: string) => assignment(id, { dueAt: new Date(2026, 10, 10) });

    expect(shouldRankWithAi([due('a')])).toBe(false);
    expect(shouldRankWithAi([due('a'), due('b')])).toBe(true);
    expect(shouldRankWithAi([due('a'), due('b'), due('c')])).toBe(true);
  });
});
