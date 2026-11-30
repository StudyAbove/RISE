import { addDays } from 'date-fns';

import type { Assignment } from '../../../repositories/assignmentsRepository';
import { OVERDUE_DAYS } from '../../assignments/utils/assignmentPriority';
import {
  guessAssignmentKind,
  type AssignmentKind,
} from '../../assignments/utils/assignmentEstimate';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Default "due soon" lead time for kinds without their own window. */
const DEFAULT_DUE_SOON_MS = 7 * DAY_MS;

/**
 * How far ahead an assignment counts as "due soon" on the Study page,
 * by kind. Bigger work needs a longer runway.
 */
export const DUE_SOON_WINDOW_MS: Partial<Record<AssignmentKind, number>> = {
  homework: 7 * DAY_MS,
  lab: 7 * DAY_MS, // lab reports
  exam: 10.5 * DAY_MS, // tests: 1½ weeks
  project: 14 * DAY_MS,
};

export function getDueSoonWindowMs(kind: AssignmentKind): number {
  return DUE_SOON_WINDOW_MS[kind] ?? DEFAULT_DUE_SOON_MS;
}

/**
 * True when the assignment is due between now and its kind's window, or is
 * unfinished and overdue by no more than OVERDUE_DAYS (7). That's the same
 * cutoff the Study and List pages use, so the progress chart never counts
 * work the student can't see there. Completed work due in the window still
 * counts, so the chart can show it. Work with no due date doesn't.
 */
export function isAssignmentDueSoon(
  assignment: Pick<Assignment, 'dueAt' | 'completed' | 'kind' | 'title' | 'description'>,
  now: Date,
): boolean {
  const { dueAt } = assignment;
  if (dueAt === null) return false;

  const dueTime = dueAt.getTime();
  const currentTime = now.getTime();
  if (!Number.isFinite(dueTime) || !Number.isFinite(currentTime)) return false;

  if (dueTime < currentTime) {
    // Same boundary as isPastAssignment.
    return !assignment.completed && dueAt >= addDays(now, -OVERDUE_DAYS);
  }

  const kind =
    assignment.kind ?? guessAssignmentKind(assignment.title, assignment.description);

  return dueTime <= currentTime + getDueSoonWindowMs(kind);
}
