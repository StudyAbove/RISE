import type { Assignment } from '../../../repositories/assignmentsRepository';

/**
 * Assignments finished on time since `since` (#28), for "Assignments
 * Completed" on Analytics. Counts work from both places it gets done:
 * submitted on Canvas, or marked done in RISE, e.g. turned in on paper or
 * on another website.
 *
 * On time means finished by the due date. Work with no due date counts once
 * it's done, since it can't be late. Late work doesn't count.
 */
export function countCompletedOnTime(assignments: Assignment[], since: Date): number {
  return assignments.filter(({ completed, completedAt, dueAt }) => {
    if (!completed || !completedAt) return false;
    if (completedAt.getTime() < since.getTime()) return false;

    return !dueAt || completedAt.getTime() <= dueAt.getTime();
  }).length;
}
