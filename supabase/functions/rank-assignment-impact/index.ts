// Ranks the student's due-soon assignments from most to least impactful on
// their grades, for the Study page.
//
// POST { assignmentIds: string[] }  (2 to 25, soonest due first)
// → { mostImpactfulId, reason, saved, assignments: [{ id, gradingCategory,
//     percentOfGrade, lateAdjustedPercent }] }  (most impactful first)
//
// Ranks by how much of the class grade the student can still recover by doing
// each assignment now: its share of the grade, after the syllabus's late-work
// penalty if it's overdue (see gradeImpact.ts). Claude estimates each
// assignment's share from the syllabus (grading categories, weights and
// instructions); the late policy and the order are applied in code. If Claude
// can't be reached, the shares are estimated in code too, so there's always a
// ranking. Current grades aren't in RISE yet, so they aren't considered.
//
// The ranked list is saved in assignment_impact_rankings with a fingerprint
// per assignment. When the student finishes some, the rest of the saved list
// is returned in order without asking Claude (`saved: true`). Claude is asked
// again only when an assignment is new or changed, its class's syllabus or
// assignments change, the day changes, or the model changes.
//
// Uses the ANTHROPIC_API_KEY secret when it's set, unless the student turned
// AI off in Settings (without either, every ranking is estimated in code):
//   npx supabase secrets set ANTHROPIC_API_KEY=...

import Anthropic from 'npm:@anthropic-ai/sdk@0.134.0';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import {
  buildImpactPrompt,
  contextFingerprintSource,
  IMPACT_OUTPUT_SCHEMA,
  IMPACT_SYSTEM_PROMPT,
  MAX_ASSIGNMENTS,
  MIN_ASSIGNMENTS,
  itemFingerprintSources,
  readImpactRanking,
  reuseSavedRanking,
  type AssignmentToRank,
  type ClassSyllabus,
} from './impactRequest.ts';
import { rankByGradeImpact } from './gradeImpact.ts';
import { isAiDisabled } from '../_shared/aiPreference.ts';

// Matches the app's other AI functions. A backend environment variable can
// override it if the team changes models.
const MODEL = Deno.env.get('IMPACT_MODEL') ?? 'claude-haiku-5-5';

// Server-side fallback re-runs a declined request on another model. Haiku
// doesn't offer it, so it's only sent for models that do.
const SUPPORTS_FALLBACK = /^claude-(opus|fable|sonnet)-/.test(MODEL);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

type SyllabusRow = {
  late_work: string | null;
  grading_method: string | null;
  grading_topics: { title: string; percentage: number | null; total_count: number | null }[] | null;
};

type AssignmentRow = {
  id: string;
  course_id: string | null;
  title: string;
  description: string | null;
  kind: string | null;
  due_at: string | null;
  points_possible: number | null;
  courses: {
    name: string;
    code: string | null;
    // One syllabus per class; PostgREST may return it as an object or a list.
    syllabi: SyllabusRow | SyllabusRow[] | null;
  } | null;
};

type ClassAssignmentRow = {
  course_id: string;
  title: string;
  kind: string | null;
  points_possible: number | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readIds(body: unknown): string[] | null {
  const ids = (body as { assignmentIds?: unknown } | null)?.assignmentIds;
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))) return null;

  const unique = [...new Set(ids as string[])];
  if (unique.length < MIN_ASSIGNMENTS || unique.length > MAX_ASSIGNMENTS) return null;

  return unique;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function askClaude(anthropic: Anthropic, prompt: string) {
  const fallback =
    SUPPORTS_FALLBACK
      ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
      : { betas: [] };

  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    ...fallback,
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: IMPACT_OUTPUT_SCHEMA },
    },
    system: IMPACT_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: prompt }],
  });

  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') {
    throw new Error(`Claude returned no ranking (stop reason: ${response.stop_reason})`);
  }

  // After a fallback, the answer is the last text block.
  const text = response.content.findLast((block) => block.type === 'text');
  if (!text || text.type !== 'text') {
    throw new Error('Claude returned no ranking text');
  }

  return JSON.parse(text.text);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!serviceRoleKey) {
    return jsonResponse({ error: 'Ranking is not set up yet.', code: 'ai_unavailable' }, 503);
  }

  let requestedIds: string[] | null;
  try {
    requestedIds = readIds(await req.json());
  } catch {
    requestedIds = null;
  }

  if (!requestedIds) {
    return jsonResponse(
      { error: `Send ${MIN_ASSIGNMENTS} to ${MAX_ASSIGNMENTS} assignment IDs.`, code: 'invalid_request' },
      400,
    );
  }

  try {
    // Act as the student, so row-level security limits this to their own
    // assignments and syllabi.
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });

    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      return jsonResponse({ error: 'Sign in to RISE first.' }, 401);
    }

    const { data, error } = await supabase
      .from('assignments')
      .select(
        'id, course_id, title, description, kind, due_at, points_possible, courses(name, code, syllabi(late_work, grading_method, grading_topics(title, percentage, total_count)))',
      )
      .in('id', requestedIds)
      .is('removed_at', null)
      .eq('completed', false);

    if (error) throw error;

    const rows = (data ?? []) as unknown as AssignmentRow[];

    // Keep the app's order (soonest due first), which breaks ties.
    const order = new Map(requestedIds.map((id, index) => [id, index]));
    rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!);

    if (rows.length < MIN_ASSIGNMENTS) {
      return jsonResponse(
        { error: 'Not enough unfinished assignments to rank.', code: 'too_few_assignments' },
        422,
      );
    }

    const courseIds = [...new Set(rows.map((row) => row.course_id).filter((id): id is string => !!id))];

    const { data: classData, error: classError } = courseIds.length
      ? await supabase
          .from('assignments')
          .select('course_id, title, kind, points_possible')
          .in('course_id', courseIds)
          .is('removed_at', null)
          .order('due_at', { ascending: true, nullsFirst: false })
      : { data: [], error: null };

    if (classError) throw classError;

    const classAssignments = (classData ?? []) as ClassAssignmentRow[];

    const syllabi: ClassSyllabus[] = courseIds.map((courseId) => {
      const course = rows.find((row) => row.course_id === courseId)!.courses;
      const syllabus = Array.isArray(course?.syllabi) ? course.syllabi[0] : course?.syllabi;

      return {
        courseId,
        courseName: course?.name ?? null,
        courseCode: course?.code ?? null,
        gradingMethod: syllabus?.grading_method ?? null,
        lateWork: syllabus?.late_work ?? null,
        topics: (syllabus?.grading_topics ?? []).map((topic) => ({
          title: topic.title,
          percentage: topic.percentage === null ? null : Number(topic.percentage),
          totalCount: topic.total_count,
        })),
        classAssignments: classAssignments
          .filter((a) => a.course_id === courseId)
          .map((a) => ({ title: a.title, kind: a.kind, pointsPossible: a.points_possible })),
      };
    });

    const assignments: AssignmentToRank[] = rows.map((row) => ({
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      description: row.description,
      kind: row.kind,
      dueAt: row.due_at ? new Date(row.due_at) : null,
      pointsPossible: row.points_possible,
    }));

    const now = new Date();
    const contextFingerprint = await sha256(contextFingerprintSource(MODEL, now));
    const itemFingerprints = Object.fromEntries(
      await Promise.all(
        Object.entries(itemFingerprintSources(assignments, syllabi, now)).map(
          async ([id, source]) => [id, await sha256(source)] as const,
        ),
      ),
    );

    const { data: savedRow, error: savedError } = await supabase
      .from('assignment_impact_rankings')
      .select('context_fingerprint, item_fingerprints, reason, reason_assignment_id, assignments')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    if (savedError) throw savedError;

    // A saved list keeps Claude's estimates; the late policy and order are
    // applied again, the same way as for a fresh answer.
    const saved = savedRow && reuseSavedRanking(savedRow, contextFingerprint, itemFingerprints);
    if (saved) {
      return jsonResponse({ ...rankByGradeImpact(assignments, syllabi, now, saved), saved: true });
    }

    // A student who turned AI off in Settings gets the estimate in code, so
    // nothing about their work is sent to Claude.
    let claudeRanking = null;
    if (apiKey && !(await isAiDisabled(supabase, userData.user.id))) {
      try {
        const prompt = buildImpactPrompt(assignments, syllabi, now);
        const answer = await askClaude(new Anthropic({ apiKey }), prompt);
        claudeRanking = readImpactRanking(answer, assignments.map((a) => a.id));
        if (!claudeRanking) console.error('rank-assignment-impact: Claude returned no usable ranking');
      } catch (claudeError) {
        console.error('rank-assignment-impact: Claude unavailable, estimating in code:', claudeError);
      }
    }

    const ranking = rankByGradeImpact(assignments, syllabi, now, claudeRanking ?? undefined);

    if (!ranking) {
      throw new Error('No assignments to rank');
    }

    // Only Claude's estimates are saved. Without them, the next visit tries
    // Claude again (an estimate in code costs nothing to redo).
    if (!claudeRanking) {
      return jsonResponse({ ...ranking, saved: false });
    }

    // This client is backend-only. Never send its key to the mobile app.
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: saveError } = await admin.from('assignment_impact_rankings').upsert({
      user_id: userData.user.id,
      context_fingerprint: contextFingerprint,
      item_fingerprints: itemFingerprints,
      reason: ranking.reason,
      reason_assignment_id: ranking.mostImpactfulId,
      assignments: ranking.assignments,
      model: MODEL,
      updated_at: new Date().toISOString(),
    });

    // The student still gets this list; the next visit just asks again.
    if (saveError) console.error('rank-assignment-impact could not save:', saveError);

    return jsonResponse({ ...ranking, saved: false });
  } catch (error) {
    console.error('rank-assignment-impact failed:', error);
    return jsonResponse({ error: 'Something went wrong. Please try again.', code: 'ranking_failed' }, 500);
  }
});
