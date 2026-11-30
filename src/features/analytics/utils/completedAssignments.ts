import type { Assignment } from '../../../repositories/assignmentsRepository';

/**
 * Whether finished work counts toward "Assignments completed" on Analytics
 * (#28): finished by its due date. Work with no due date counts once it's
 * done, since it can't be late. Late work doesn't count.
 */
export function isCompletedOnTime({
  completedAt,
  dueAt,
}: {
  completedAt: Date;
  dueAt: Date | null;
}): boolean {
  return !dueAt || completedAt.getTime() <= dueAt.getTime();
}

/**
 * Assignments finished on time since `since` (#28). Counts work from both
 * places it gets done: submitted on Canvas, or marked done in RISE, e.g.
 * turned in on paper or on another website.
 */
export function countCompletedOnTime(assignments: Assignment[], since: Date): number {
  return assignments.filter(({ completed, completedAt, dueAt }) => {
    if (!completed || !completedAt) return false;
    if (completedAt.getTime() < since.getTime()) return false;

    return isCompletedOnTime({ completedAt, dueAt });
  }).length;
}
