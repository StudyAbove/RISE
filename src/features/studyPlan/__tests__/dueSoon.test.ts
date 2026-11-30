import type { Assignment } from '../../../repositories/assignmentsRepository';
import { isAssignmentDueSoon } from '../utils/dueSoon';

const now = new Date('2026-11-09T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const inDays = (days: number, extraMs = 0) =>
  new Date(now.getTime() + days * DAY_MS + extraMs);

function assignment(
  overrides: Partial<Pick<Assignment, 'dueAt' | 'completed' | 'kind' | 'title' | 'description'>>,
) {
  return {
    title: 'Untitled',
    description: null,
    dueAt: null,
    completed: false,
    kind: null,
    ...overrides,
  } as Pick<Assignment, 'dueAt' | 'completed' | 'kind' | 'title' | 'description'>;
}

describe('isAssignmentDueSoon', () => {
  it.each([
    ['homework', 7],
    ['lab', 7],
    ['exam', 10.5],
    ['project', 14],
  ] as const)('%s is due soon up to %s days out', (kind, days) => {
    expect(isAssignmentDueSoon(assignment({ kind, dueAt: inDays(days) }), now)).toBe(true);
    expect(isAssignmentDueSoon(assignment({ kind, dueAt: inDays(days, 1) }), now)).toBe(
      false,
    );
  });

  it('uses 1 week for other kinds', () => {
    expect(isAssignmentDueSoon(assignment({ kind: 'quiz', dueAt: inDays(7) }), now)).toBe(true);
    expect(isAssignmentDueSoon(assignment({ kind: 'quiz', dueAt: inDays(8) }), now)).toBe(false);
  });

  it('guesses the kind from the title when none is saved', () => {
    const dueAt = inDays(12);

    expect(isAssignmentDueSoon(assignment({ title: 'Final Project', dueAt }), now)).toBe(true);
    expect(isAssignmentDueSoon(assignment({ title: 'Lab Report 3', dueAt }), now)).toBe(false);
  });

  it('includes unfinished work overdue by up to 7 days, like Study and List', () => {
    expect(isAssignmentDueSoon(assignment({ kind: 'homework', dueAt: inDays(-1) }), now)).toBe(
      true,
    );
    expect(isAssignmentDueSoon(assignment({ kind: 'project', dueAt: inDays(-7) }), now)).toBe(
      true,
    );
  });

  it('stops counting work overdue by more than 7 days', () => {
    expect(
      isAssignmentDueSoon(assignment({ kind: 'homework', dueAt: inDays(-7, -1) }), now),
    ).toBe(false);
    expect(isAssignmentDueSoon(assignment({ kind: 'project', dueAt: inDays(-30) }), now)).toBe(
      false,
    );
  });

  it('excludes completed overdue work', () => {
    expect(
      isAssignmentDueSoon(
        assignment({ kind: 'homework', dueAt: inDays(-1), completed: true }),
        now,
      ),
    ).toBe(false);
  });

  it('keeps completed work that is due within the window', () => {
    expect(
      isAssignmentDueSoon(assignment({ kind: 'homework', dueAt: inDays(2), completed: true }), now),
    ).toBe(true);
  });

  it('excludes work without a valid due date', () => {
    expect(isAssignmentDueSoon(assignment({ kind: 'homework' }), now)).toBe(false);
    expect(
      isAssignmentDueSoon(assignment({ kind: 'homework', dueAt: new Date('invalid') }), now),
    ).toBe(false);
  });
});
