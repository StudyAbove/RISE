import type { Assignment } from '../../../repositories/assignmentsRepository';
import { sortByPriority } from '../../assignments/utils/assignmentPriority';
import { isAssignmentDueSoon } from './dueSoon';

// Keep in sync with supabase/functions/rank-assignment-impact/impactRequest.ts.
/** Claude picks the most impactful assignment only when there are more than 2. */
export const MIN_AI_RANKING_ASSIGNMENTS = 3;
export const MAX_AI_RANKING_ASSIGNMENTS = 25;

/**
 * Unfinished due-soon work that could be the most impactful, overdue first
 * then soonest due. Capped at what the ranking function accepts.
 */
export function getImpactCandidates(assignments: Assignment[], now: Date): Assignment[] {
  return sortByPriority(
    assignments.filter((a) => !a.completed && isAssignmentDueSoon(a, now)),
  ).slice(0, MAX_AI_RANKING_ASSIGNMENTS);
}

/** True when there are enough candidates to ask Claude to rank them. */
export function shouldRankWithAi(candidates: Assignment[]): boolean {
  return candidates.length >= MIN_AI_RANKING_ASSIGNMENTS;
}
