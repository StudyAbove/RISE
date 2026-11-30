// Picks which of the student's due-soon assignments matters most for their
// grades, for the Study page.
//
// POST { assignmentIds: string[] }  (3 to 25, soonest due first)
// → { mostImpactfulId, reason, assignments: [{ id, gradingCategory,
//     percentOfGrade, lateAdjustedPercent }] }
//
// Reads each class's syllabus (grading categories and their weights, and the
// late-work policy) and asks Claude how much of the class grade each
// assignment is likely worth, then which one to focus on. Current grades
// aren't in RISE yet, so they aren't considered.
//
// Needs the ANTHROPIC_API_KEY secret:
//   npx supabase secrets set ANTHROPIC_API_KEY=...

import Anthropic from 'npm:@anthropic-ai/sdk@0.134.0';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import {
  buildImpactPrompt,
  IMPACT_OUTPUT_SCHEMA,
  IMPACT_SYSTEM_PROMPT,
  MAX_ASSIGNMENTS,
  MIN_ASSIGNMENTS,
  readImpactRanking,
  type AssignmentToRank,
  type ClassSyllabus,
} from './impactRequest.ts';

const DEFAULT_MODEL = 'claude-opus-5-5';
// A backend environment variable can override it if the team changes models.
const MODEL = Deno.env.get('IMPACT_MODEL') ?? DEFAULT_MODEL;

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

function readIds(body: unknown): string[] | null {
  const ids = (body as { assignmentIds?: unknown } | null)?.assignmentIds;
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) return null;

  const unique = [...new Set(ids as string[])];
  if (unique.length < MIN_ASSIGNMENTS || unique.length > MAX_ASSIGNMENTS) return null;

  return unique;
}

async function askClaude(anthropic: Anthropic, prompt: string) {
  // Fallbacks re-run a declined request on another model; only the default
  // model is known to accept them.
  const fallback =
    MODEL === DEFAULT_MODEL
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

  if (!apiKey) {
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
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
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

    const answer = await askClaude(
      new Anthropic({ apiKey }),
      buildImpactPrompt(assignments, syllabi, new Date()),
    );

    const ranking = readImpactRanking(answer, assignments.map((a) => a.id));

    if (!ranking) {
      throw new Error('Claude returned no usable ranking');
    }

    return jsonResponse(ranking);
  } catch (error) {
    console.error('rank-assignment-impact failed:', error);
    return jsonResponse({ error: 'Something went wrong. Please try again.', code: 'ranking_failed' }, 500);
  }
});
