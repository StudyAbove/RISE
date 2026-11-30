import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from '../lib/supabase';

export type AssignmentImpact = {
  id: string;
  /** The syllabus grading category it falls under, if Claude found one. */
  gradingCategory: string | null;
  /** Likely share of the class's final grade, 0-100. */
  percentOfGrade: number;
  /** What's still earnable after the late-work policy, 0-100. */
  lateAdjustedPercent: number;
};

export type ImpactRanking = {
  mostImpactfulId: string;
  /** One sentence for the student, or null when Claude gave no usable pick. */
  reason: string | null;
  assignments: AssignmentImpact[];
};

export type ImpactRankingErrorCode =
  | 'ai_unavailable'
  | 'invalid_request'
  | 'too_few_assignments'
  | 'ranking_failed'
  | 'invalid_response';

export class ImpactRankingError extends Error {
  constructor(public code: ImpactRankingErrorCode) {
    super(`Could not rank assignments (${code}).`);
    this.name = 'ImpactRankingError';
  }
}

const isPercent = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;

function isImpactRanking(data: unknown): data is ImpactRanking {
  const ranking = data as ImpactRanking | null;

  return (
    !!ranking &&
    typeof ranking.mostImpactfulId === 'string' &&
    (ranking.reason === null || typeof ranking.reason === 'string') &&
    Array.isArray(ranking.assignments) &&
    ranking.assignments.every(
      (a) =>
        typeof a?.id === 'string' &&
        (a.gradingCategory === null || typeof a.gradingCategory === 'string') &&
        isPercent(a.percentOfGrade) &&
        isPercent(a.lateAdjustedPercent),
    ) &&
    ranking.assignments.some((a) => a.id === ranking.mostImpactfulId)
  );
}

/**
 * Ask the rank-assignment-impact Edge Function which assignment matters most
 * for the student's grades, using each class's syllabus. Send IDs soonest
 * due first (see getImpactCandidates); the backend reads the saved details.
 */
export async function requestImpactRanking(assignmentIds: string[]): Promise<ImpactRanking> {
  const { data, error } = await supabase.functions.invoke('rank-assignment-impact', {
    method: 'POST',
    body: { assignmentIds },
  });

  if (error) {
    if (error instanceof FunctionsHttpError) {
      try {
        const details = await error.context.json();
        if (typeof details?.code === 'string') {
          throw new ImpactRankingError(details.code as ImpactRankingErrorCode);
        }
      } catch (responseError) {
        if (responseError instanceof ImpactRankingError) throw responseError;
        // An unreadable error response uses the generic failure below.
      }
    }

    throw new ImpactRankingError('ranking_failed');
  }

  if (!isImpactRanking(data)) {
    throw new ImpactRankingError('invalid_response');
  }

  return data;
}
