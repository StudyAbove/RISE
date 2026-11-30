import { useEffect, useMemo, useState } from 'react';

import type { Assignment } from '../../../repositories/assignmentsRepository';
import { requestImpactRanking } from '../../../repositories/assignmentImpactRepository';
import { getImpactCandidates, shouldRankWithAi } from '../utils/mostImpactful';

/**
 * Of the given assignments, the ID of the due-soon one that matters most for
 * the student's grades. Pass only what's on screen, so the pick is always
 * visible.
 *
 * Null while loading, when there's nothing due soon, or if the
 * ranking fails.
 *
 * With 2 or more, the backend ranks them by how much of the grade is still
 * recoverable by doing each now: its share of the class grade from the
 * syllabus, after the late-work penalty if it's overdue. With just 1, it's
 * that one.
 */
export function useMostImpactfulAssignment(
  assignments: Assignment[],
  now: Date,
): string | null {
  const candidates = useMemo(
    () => getImpactCandidates(assignments, now),
    [assignments, now],
  );

  // Only ask again when the set of work changes, not every minute the
  // clock ticks. The day is included because overdue status changes with it.
  const key = `${now.toDateString()}|${candidates.map((a) => a.id).join(',')}`;
  const useAi = shouldRankWithAi(candidates);
  const firstByPriority = candidates[0]?.id ?? null;

  const [aiPick, setAiPick] = useState<{ key: string; id: string } | null>(null);

  useEffect(() => {
    if (!useAi) return;

    let active = true;

    requestImpactRanking(candidates.map((a) => a.id))
      .then((ranking) => {
        if (active) setAiPick({ key, id: ranking.mostImpactfulId });
      })
      .catch(() => {
        // No warning is better than a wrong one; the list still shows.
      });

    return () => {
      active = false;
    };
    // `key` captures everything about `candidates` this depends on.
  }, [key, useAi]);

  if (!useAi) return firstByPriority;

  return aiPick?.key === key ? aiPick.id : null;
}
