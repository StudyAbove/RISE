// What rank-assignment-impact sends to Claude and how it checks the answer.
// Kept apart from index.ts so Jest can test it without Deno.
//
// Claude ranks every due-soon assignment from most to least impactful. The
// ranked list is saved, so when the student finishes the top one the next
// one moves up without asking Claude again.

/** Most assignments ranked in one request. The app sends the soonest due. */
export const MAX_ASSIGNMENTS = 25;

/**
 * Fewest assignments to rank (the Study page asks from 2). With 2, which one
 * protects more of the grade can differ from which is due first.
 */
export const MIN_ASSIGNMENTS = 2;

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
  /** The first of `assignments`. */
  mostImpactfulId: string;
  /**
   * One sentence for the student about the most impactful assignment. Null
   * when Claude's reason was about an assignment that's since been finished.
   */
  reason: string | null;
  /** Most to least impactful. */
  assignments: AssignmentImpact[];
};

/** JSON schema for Claude's answer (structured outputs). */
export const IMPACT_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ranking: {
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
    reason: { type: 'string' },
  },
  required: ['ranking', 'reason'],
  additionalProperties: false,
} as const;

export const IMPACT_SYSTEM_PROMPT = `You help a college student decide which upcoming assignments matter most for their grades, for a student planner app.

For each assignment, work out how much of its class's final grade it is likely worth, using the class syllabus:
- Weighted categories: find the category the assignment fits (by title, kind and instructions) and divide the category's weight by how many assignments are in it. Use the category's count when given; otherwise count the class's assignments that fit the category.
- Points: divide the assignment's points by the class's total points.
- No syllabus or no grading details: make a cautious estimate from the kind of work (an exam or final project is usually worth far more than one homework or discussion post).

Then apply the late-work policy to overdue assignments: late_adjusted_percent is how much of the grade the student can still earn by doing it now. If late work isn't accepted, it's 0; if there's a penalty, take it off; if the policy is unknown, assume a moderate penalty. For work not yet due, late_adjusted_percent equals percent_of_grade.

ranking: every assignment, ordered from most to least impactful, where more impactful means the student's effort now protects more of their grade. Order mostly by late_adjusted_percent, and use the due date to break near ties. The student will work down this list, so the order matters all the way through. The student's current grades aren't available, so don't guess at them.

reason: one short, encouraging sentence to the student saying why the first assignment matters most, e.g. "Midterm 2 is worth about 20% of your BIO 101 grade." Don't mention ids.

Percentages are of that class's final grade, from 0 to 100. Include every assignment id you're given exactly once.`;

const utcDay = (date: Date) => Math.floor(date.getTime() / DAY_MS);

// In whole calendar days, so the prompt (and the saved list's fingerprints)
// stays the same through the day and only changes when work goes overdue
// or the date moves on.
function describeDue(dueAt: Date | null, now: Date): string {
  if (!dueAt) return 'no due date';

  const days = utcDay(dueAt) - utcDay(now);

  if (dueAt < now) {
    return days === 0 ? 'overdue (was due today)' : `overdue by ${-days} days`;
  }

  return days === 0 ? 'due today' : `due in ${days} days`;
}

function classLabel(syllabus: ClassSyllabus | undefined): string {
  return syllabus ? syllabus.courseCode || syllabus.courseName || 'Unnamed class' : 'no class';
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

function describeAssignment(
  assignment: AssignmentToRank,
  syllabus: ClassSyllabus | undefined,
  now: Date,
): string {
  const lines = [
    `id: ${assignment.id}`,
    `title: ${assignment.title}`,
    `class: ${classLabel(syllabus)}`,
    `status: ${describeDue(assignment.dueAt, now)}`,
  ];

  if (assignment.kind) lines.push(`kind: ${assignment.kind}`);
  if (assignment.pointsPossible !== null) lines.push(`points: ${assignment.pointsPossible}`);

  const description = assignment.description?.trim();
  if (description) {
    lines.push(`instructions: ${description.slice(0, MAX_DESCRIPTION_LENGTH)}`);
  }

  return lines.join('\n');
}

function syllabusFor(assignment: AssignmentToRank, syllabi: ClassSyllabus[]) {
  return syllabi.find((s) => s.courseId === assignment.courseId);
}

/** The classes, then the assignments to rank, as plain text. */
export function buildImpactPrompt(
  assignments: AssignmentToRank[],
  syllabi: ClassSyllabus[],
  now: Date,
): string {
  const classIds = new Set(assignments.map((a) => a.courseId));
  const classes = syllabi.filter((s) => classIds.has(s.courseId));

  return [
    `Today is ${now.toISOString().slice(0, 10)}.`,
    '## Classes',
    classes.map(describeClass).join('\n\n') || 'No class details.',
    '## Assignments to rank',
    assignments.map((a) => describeAssignment(a, syllabusFor(a, syllabi), now)).join('\n\n'),
  ].join('\n\n');
}

/**
 * What the whole saved list depends on, as one string to hash: the model,
 * the instructions and the day. Any change means asking Claude again.
 */
export function contextFingerprintSource(model: string, now: Date): string {
  return [model, IMPACT_SYSTEM_PROMPT, now.toISOString().slice(0, 10)].join('\n\n');
}

/**
 * What each assignment's place in the list depends on, as a string to hash
 * per assignment: its own details and status, and its class's syllabus and
 * assignments. Finishing one assignment doesn't change the others', so the
 * rest of the list can be reused.
 */
export function itemFingerprintSources(
  assignments: AssignmentToRank[],
  syllabi: ClassSyllabus[],
  now: Date,
): Record<string, string> {
  return Object.fromEntries(
    assignments.map((assignment) => {
      const syllabus = syllabusFor(assignment, syllabi);
      const source = [
        describeAssignment(assignment, syllabus, now),
        syllabus ? describeClass(syllabus) : 'no class',
      ].join('\n\n');

      return [assignment.id, source];
    }),
  );
}

export type SavedRankingRow = {
  context_fingerprint: unknown;
  item_fingerprints: unknown;
  reason: unknown;
  reason_assignment_id: unknown;
  assignments: unknown;
};

/**
 * The saved list narrowed to the current assignments, in its saved order,
 * or null if Claude needs to be asked again: the context changed, or any
 * current assignment is new or changed since the list was saved. Finished
 * assignments simply drop out.
 */
export function reuseSavedRanking(
  row: SavedRankingRow,
  contextFingerprint: string,
  itemFingerprints: Record<string, string>,
): ImpactRanking | null {
  if (row.context_fingerprint !== contextFingerprint) return null;
  if (!row.item_fingerprints || typeof row.item_fingerprints !== 'object') return null;
  if (!Array.isArray(row.assignments)) return null;

  const savedFingerprints = row.item_fingerprints as Record<string, unknown>;
  const currentIds = Object.keys(itemFingerprints);

  if (currentIds.some((id) => savedFingerprints[id] !== itemFingerprints[id])) return null;

  const saved = row.assignments as Partial<AssignmentImpact>[];
  const current = new Set(currentIds);

  // Run it back through the same checks as a fresh answer.
  const ranking = readImpactRanking(
    {
      ranking: saved
        .filter((a) => typeof a.id === 'string' && current.has(a.id))
        .map((a) => ({
          id: a.id,
          grading_category: a.gradingCategory,
          percent_of_grade: a.percentOfGrade,
          late_adjusted_percent: a.lateAdjustedPercent,
        })),
      reason: typeof row.reason === 'string' ? row.reason : '',
    },
    currentIds,
  );

  // Every current assignment must still have a place in the list.
  if (!ranking || ranking.assignments.length !== currentIds.length) return null;

  // Claude's sentence is about the assignment that was first when it ranked.
  if (ranking.mostImpactfulId !== row.reason_assignment_id) {
    return { ...ranking, reason: null };
  }

  return ranking;
}

function toPercent(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;

  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

/**
 * Keep only answers for assignments we asked about, in Claude's order, with
 * percentages in range. Returns null when nothing usable came back.
 */
export function readImpactRanking(
  answer: {
    ranking?: { id?: unknown; grading_category?: unknown; percent_of_grade?: unknown; late_adjusted_percent?: unknown }[];
    reason?: unknown;
  },
  requestedIds: string[],
): ImpactRanking | null {
  const remaining = new Set(requestedIds);
  const assignments: AssignmentImpact[] = [];

  for (const entry of answer.ranking ?? []) {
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

  const reason =
    typeof answer.reason === 'string' && answer.reason.trim()
      ? answer.reason.trim().slice(0, MAX_REASON_LENGTH)
      : null;

  return { mostImpactfulId: assignments[0].id, reason, assignments };
}
