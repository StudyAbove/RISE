import type { Assignment } from '../../../repositories/assignmentsRepository';
import { getAssignmentProgressPercent } from '../../assignments/utils/assignmentProgress';
import { isAssignmentDueSoon } from './dueSoon';

export type StudyProgress = {
  completed: number;
  /** Not done, with some microtasks checked off. */
  inProgress: number;
  /** Not done, with nothing checked off yet. */
  needToStart: number;
  total: number;
  /**
   * 0–100: the average of each assignment's progress bar, so finished work
   * counts fully and work in progress counts partly.
   */
  overallPercent: number;
};

/**
 * The Study page's progress chart: how far along the student is on work
 * that's due soon (see isAssignmentDueSoon), including unfinished overdue
 * work and finished work that's still within its due-soon window.
 */
export function getStudyProgress(assignments: Assignment[], now: Date): StudyProgress {
  const progress: StudyProgress = {
    completed: 0,
    inProgress: 0,
    needToStart: 0,
    total: 0,
    overallPercent: 0,
  };
  let percentSum = 0;

  for (const assignment of assignments) {
    if (!isAssignmentDueSoon(assignment, now)) continue;

    const percent = getAssignmentProgressPercent(assignment);

    progress.total += 1;
    percentSum += percent;

    if (assignment.completed) progress.completed += 1;
    else if (percent > 0) progress.inProgress += 1;
    else progress.needToStart += 1;
  }

  if (progress.total > 0) {
    progress.overallPercent = Math.round(percentSum / progress.total);
  }

  return progress;
}
