// What rank-assignment-impact sends to Claude and how it checks the answer.
// Kept apart from index.ts so Jest can test it without Deno.

/** Most assignments ranked in one request. The app sends the soonest due. */
export const MAX_ASSIGNMENTS = 25;

/** Fewest assignments worth asking Claude about (the Study page asks for 3+). */
export const MIN_ASSIGNMENTS = 3;

// Other work in the class, so Claude can tell how many share a category.
const MAX_CLASS_ASSIGNMENTS = 80;

const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_LATE_WORK_LENGTH = 1500;
const MAX_REASON_LENGTH = 200;

const DAY_MS = 24 * 60 * 60 * 1000;

export type GradingTopic = {
  title: string;
  percentage: number | null;
  totalCount: number | null;
};

export type ClassSyllabus = {
  courseId: string;
  courseName: string | null;
  courseCode: string | null;
  /** 'points', 'weighted_categories' or 'other'; null without a syllabus. */
  gradingMethod: string | null;
  lateWork: string | null;
  topics: GradingTopic[];
  /** Every assignment in the class, for counting and for point totals. */
  classAssignments: { title: string; kind: string | null; pointsPossible: number | null }[];
};

export type AssignmentToRank = {
  id: string;
  courseId: string | null;
  title: string;
  description: string | null;
  kind: string | null;
  dueAt: Date | null;
  pointsPossible: number | null;
};

export type AssignmentImpact = {
  id: string;
  /** The syllabus category it falls under, if any. */
  gradingCategory: string | null;
  /** Its likely share of the final class grade, 0-100. */
  percentOfGrade: number;
  /** What's still earnable after the late-work policy, 0-100. */
  lateAdjustedPercent: number;
};

export type ImpactRanking = {
  mostImpactfulId: string;
  /** One sentence for the student; null when RISE picked instead of Claude. */
  reason: string | null;
  assignments: AssignmentImpact[];
};

/** JSON schema for Claude's answer (structured outputs). */
export const IMPACT_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    assignments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          grading_category: { type: ['string', 'null'] },
          percent_of_grade: { type: 'number' },
          late_adjusted_percent: { type: 'number' },
        },
        required: ['id', 'grading_category', 'percent_of_grade', 'late_adjusted_percent'],
        additionalProperties: false,
      },
    },
    most_impactful_id: { type: 'string' },
    reason: { type: 'string' },
  },
  required: ['assignments', 'most_impactful_id', 'reason'],
  additionalProperties: false,
} as const;

export const IMPACT_SYSTEM_PROMPT = `You help a college student decide which upcoming assignment matters most for their grades, for a student planner app.

For each assignment, work out how much of its class's final grade it is likely worth, using the class syllabus:
- Weighted categories: find the category the assignment fits (by title, kind and instructions) and divide the category's weight by how many assignments are in it. Use the category's count when given; otherwise count the class's assignments that fit the category.
- Points: divide the assignment's points by the class's total points.
- No syllabus or no grading details: make a cautious estimate from the kind of work (an exam or final project is usually worth far more than one homework or discussion post).

Then apply the late-work policy to overdue assignments: late_adjusted_percent is how much of the grade the student can still earn by doing it now. If late work isn't accepted, it's 0; if there's a penalty, take it off; if the policy is unknown, assume a moderate penalty. For work not yet due, late_adjusted_percent equals percent_of_grade.

Pick the single most impactful assignment: the one where the student's effort now protects the most of their grade. Weigh mostly late_adjusted_percent, and use the due date to break near ties. The student's current grades aren't available, so don't guess at them.

reason: one short, encouraging sentence to the student saying why this one matters most, e.g. "Midterm 2 is worth about 20% of your BIO 101 grade." Don't mention ids.

Percentages are of that class's final grade, from 0 to 100. Return one entry for every assignment id you're given.`;

function describeDue(dueAt: Date | null, now: Date): string {
  if (!dueAt) return 'no due date';

  const days = (dueAt.getTime() - now.getTime()) / DAY_MS;
  const rounded = Math.round(Math.abs(days) * 10) / 10;

  return days < 0 ? `overdue by ${rounded} days` : `due in ${rounded} days`;
}

function describeClass(syllabus: ClassSyllabus): string {
  const name = [syllabus.courseCode, syllabus.courseName].filter(Boolean).join(' - ');
  const lines = [`class: ${name || 'Unnamed class'}`];

  if (!syllabus.gradingMethod) {
    lines.push('syllabus: not available');
  } else {
    lines.push(`grading method: ${syllabus.gradingMethod}`);

    for (const topic of syllabus.topics) {
      const weight = topic.percentage === null ? 'weight unknown' : `${topic.percentage}%`;
      const count = topic.totalCount === null ? '' : `, ${topic.totalCount} total`;
      lines.push(`- category: ${topic.title} (${weight}${count})`);
    }

    if (syllabus.gradingMethod === 'points') {
      const total = syllabus.classAssignments.reduce(
        (sum, a) => sum + (a.pointsPossible ?? 0),
        0,
      );
      if (total > 0) lines.push(`total points in class: ${total}`);
    }
  }

  const lateWork = syllabus.lateWork?.trim();
  lines.push(
    `late work policy: ${lateWork ? lateWork.slice(0, MAX_LATE_WORK_LENGTH) : 'not given'}`,
  );

  const others = syllabus.classAssignments.slice(0, MAX_CLASS_ASSIGNMENTS);
  if (others.length > 0) {
    lines.push('all assignments in this class:');
    for (const other of others) {
      const details = [other.kind, other.pointsPossible === null ? null : `${other.pointsPossible} pts`]
        .filter(Boolean)
        .join(', ');
      lines.push(`- ${other.title}${details ? ` (${details})` : ''}`);
    }
  }

  return lines.join('\n');
}

/** The classes, then the assignments to rank, as plain text. */
export function buildImpactPrompt(
  assignments: AssignmentToRank[],
  syllabi: ClassSyllabus[],
  now: Date,
): string {
  const classIds = new Set(assignments.map((a) => a.courseId));
  const classes = syllabi.filter((s) => classIds.has(s.courseId));
  const classLabel = new Map(
    classes.map((s) => [s.courseId, s.courseCode || s.courseName || 'Unnamed class']),
  );

  const assignmentBlocks = assignments.map((assignment) => {
    const lines = [
      `id: ${assignment.id}`,
      `title: ${assignment.title}`,
      `class: ${(assignment.courseId && classLabel.get(assignment.courseId)) || 'no class'}`,
      `status: ${describeDue(assignment.dueAt, now)}`,
    ];

    if (assignment.kind) lines.push(`kind: ${assignment.kind}`);
    if (assignment.pointsPossible !== null) lines.push(`points: ${assignment.pointsPossible}`);

    const description = assignment.description?.trim();
    if (description) {
      lines.push(`instructions: ${description.slice(0, MAX_DESCRIPTION_LENGTH)}`);
    }

    return lines.join('\n');
  });

  return [
    `Today is ${now.toISOString()}.`,
    '## Classes',
    classes.map(describeClass).join('\n\n') || 'No class details.',
    '## Assignments to rank',
    assignmentBlocks.join('\n\n'),
  ].join('\n\n');
}

function toPercent(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;

  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

/**
 * Keep only answers for assignments we asked about, with percentages in
 * range. If Claude's pick is missing or isn't one of them, pick the one with
 * the most grade still earnable. Returns null when nothing usable came back.
 */
export function readImpactRanking(
  answer: {
    assignments?: { id?: unknown; grading_category?: unknown; percent_of_grade?: unknown; late_adjusted_percent?: unknown }[];
    most_impactful_id?: unknown;
    reason?: unknown;
  },
  requestedIds: string[],
): ImpactRanking | null {
  const remaining = new Set(requestedIds);
  const assignments: AssignmentImpact[] = [];

  for (const entry of answer.assignments ?? []) {
    if (typeof entry.id !== 'string' || !remaining.has(entry.id)) continue;

    const percentOfGrade = toPercent(entry.percent_of_grade);
    const lateAdjusted = toPercent(entry.late_adjusted_percent);
    if (percentOfGrade === null || lateAdjusted === null) continue;

    const category =
      typeof entry.grading_category === 'string' && entry.grading_category.trim()
        ? entry.grading_category.trim()
        : null;

    // Ignore a second answer for the same assignment.
    remaining.delete(entry.id);
    assignments.push({
      id: entry.id,
      gradingCategory: category,
      percentOfGrade,
      // Late penalties can only lower what's earnable.
      lateAdjustedPercent: Math.min(lateAdjusted, percentOfGrade),
    });
  }

  if (assignments.length === 0) return null;

  const claudePick = assignments.find((a) => a.id === answer.most_impactful_id);

  if (claudePick) {
    const reason =
      typeof answer.reason === 'string' && answer.reason.trim()
        ? answer.reason.trim().slice(0, MAX_REASON_LENGTH)
        : null;

    return { mostImpactfulId: claudePick.id, reason, assignments };
  }

  // Ties go to the earlier one in the request, which the app sends soonest due first.
  const best = assignments.reduce((top, a) =>
    a.lateAdjustedPercent > top.lateAdjustedPercent ? a : top,
  );

  return { mostImpactfulId: best.id, reason: null, assignments };
}
