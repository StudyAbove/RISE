// Works out, in code, how much of a class grade each assignment can still
// protect, and ranks by it. Kept apart from index.ts so Jest can test it
// without Deno.
//
// "Recoverable" is the share of the final grade the student can still earn by
// turning the work in today: its full weight when it isn't due yet, or its
// weight after the syllabus's late-work penalty when it's overdue (0 once late
// work stops being accepted).
//
// Claude's estimate of an assignment's weight is used when there is one,
// since it reads categories and instructions better than keyword matching.
// The late policy and the final order are always applied here, so the
// ranking follows the same rule every time, and still works when Claude
// can't be reached.

import type {
  AssignmentImpact,
  AssignmentToRank,
  ClassSyllabus,
  ImpactRanking,
} from './impactRequest.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Recoverable shares this close (in grade %) count as a tie. */
const TIE_PERCENT = 0.5;

/**
 * What's earnable when the policy can't be read: a moderate penalty, like the
 * one Claude is told to assume.
 */
export const UNKNOWN_POLICY_EARNABLE = 0.8;

// ---------- Late-work policy ----------

export type LatePolicy =
  | { kind: 'unknown' }
  | { kind: 'not_accepted' }
  | {
      kind: 'penalty';
      /** Fraction of the assignment lost for each day late, 0-1. */
      perDay: number;
      /** Fraction lost once for being late at all, 0-1. */
      flat: number;
      /** Days late after which it's no longer accepted; null for no limit. */
      maxDays: number | null;
    };

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14,
  fifteen: 15, twenty: 20, fifty: 50,
};

/** Lowercase, with number words as digits ("three days" → "3 days"). */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\b(a|one) week\b/g, '7 days')
    .replace(/\b(a|one) day\b/g, '1 day')
    .replace(/\b([a-z]+)\b/g, (word) =>
      NUMBER_WORDS[word] === undefined ? word : String(NUMBER_WORDS[word]),
    )
    .replace(/\s+/g, ' ');
}

/** "48 hours" → 2, "2 weeks" → 14, "3 days" → 3. */
function toDays(amount: number, unit: string): number {
  if (unit.startsWith('hour')) return Math.ceil(amount / 24);
  if (unit.startsWith('week')) return amount * 7;
  return amount;
}

const DURATION = String.raw`(\d+(?:\.\d+)?)\s*(?:calendar |school |business )?(hours?|days?|weeks?)`;

function findPerDay(text: string): number | null {
  // "10% per day", "lose 5 percent each day", "10% off for every day late"
  const percent = text.match(
    /(\d+(?:\.\d+)?)\s*(?:%|percent)[^.;]*?\b(?:per|each|a|every|for each|for every)\s+(?:calendar |school |business )?(day|week)/,
  );
  if (percent) {
    const fraction = Number(percent[1]) / 100;
    return percent[2] === 'week' ? fraction / 7 : fraction;
  }

  // "a letter grade per day" is about 10%.
  if (/(?:1|a|one) (?:full )?letter grade[^.;]*?\b(?:per|each|a|every) day/.test(text)) return 0.1;

  return null;
}

function findFlat(text: string): number | null {
  if (/\bhalf (?:credit|points)\b|\b50 ?(?:%|percent) (?:credit|of the (?:points|grade))\b/.test(text)) {
    return 0.5;
  }

  // "late work receives 70% credit" / "can earn up to 80% of the points"
  const credit = text.match(
    /(?:receive|earn|get|worth|for|eligible for)[^.;]*?\b(\d+(?:\.\d+)?)\s*(?:%|percent) (?:credit|of (?:the )?(?:points|grade|credit|original))/,
  );
  if (credit) return (100 - Number(credit[1])) / 100;

  // "a 20% penalty", "20% off", "a 10% deduction"
  const penalty = text.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(?:penalty|off|deduction|reduction|late penalty)/);
  if (penalty) return Number(penalty[1]) / 100;

  return null;
}

function findMaxDays(text: string): number | null {
  const limit = text.match(
    new RegExp(
      String.raw`(?:up to|within|no more than|no later than|maximum of|max(?:imum)?|for)\s+${DURATION}(?:\s+(?:late|after|past))?`,
    ),
  );
  if (limit) return toDays(Number(limit[1]), limit[2]);

  // "not accepted after 3 days", "after 1 week, late work gets a zero"
  const after = text.match(
    new RegExp(String.raw`after\s+${DURATION}[^.;]*?(?:not|n't|zero|no credit|0 points)`),
  );
  if (after) return toDays(Number(after[1]), after[2]);

  const notAcceptedAfter = text.match(
    new RegExp(String.raw`(?:not|n't) (?:be )?accepted[^.;]*?\bafter\s+${DURATION}`),
  );
  if (notAcceptedAfter) return toDays(Number(notAcceptedAfter[1]), notAcceptedAfter[2]);

  return null;
}

// Nouns that mean "all late work", as opposed to one kind ("no late lab reports").
const GENERIC_WORK = /^(?:work|assignments?|submissions?|anything|items?|work of any kind)$/;

// "No late lab reports are accepted", "late quizzes will not be accepted".
const KIND_NOT_ACCEPTED = [
  /\bno late ([a-z]+(?: [a-z]+)?) (?:are |is |will be |can be )?(?:accepted|allowed|taken)\b/g,
  /\blate ([a-z]+(?: [a-z]+)?) (?:are|is|will|can|cannot|won't|can't)(?: not| never)? (?:be )?(?:accepted|allowed|taken)\b/g,
];

/**
 * The kinds of work the policy says are never accepted late, e.g.
 * ["lab reports"] for "No late lab reports are accepted." All-work rules
 * ("no late work") aren't listed: they're the general policy.
 */
export function kindsNotAcceptedLate(lateWork: string | null | undefined): string[] {
  const raw = lateWork?.trim();
  if (!raw) return [];

  const text = normalize(raw);
  const kinds = new Set<string>();

  for (const pattern of KIND_NOT_ACCEPTED) {
    for (const match of text.matchAll(pattern)) {
      const kind = match[1].replace(/^(?:a|any|the) /, '');
      const negative = /\b(?:no late|not|never|cannot|won't|can't)\b/.test(match[0]);
      if (negative && !GENERIC_WORK.test(kind)) kinds.add(kind);
    }
  }

  return [...kinds];
}

/** The policy text with sentences about specific kinds of work removed. */
function withoutKindRules(text: string, kinds: string[]): string {
  if (kinds.length === 0) return text;

  return text
    .split(/(?<=[.;])\s+/)
    .filter((sentence) => !kinds.some((kind) => sentence.includes(kind)))
    .join(' ');
}

const NOT_ACCEPTED =
  /\bno late (?:work|assignments?|submissions?)\b|(?:not|n't|never) (?:be )?accept(?:ed)?\b|\bnot accept(?:ed)? late\b|\bzero (?:for|if) (?:any )?late\b|late (?:work|assignments?|submissions?) (?:will )?(?:receive|get|earn) (?:a )?(?:zero|0|no credit)/;

const NO_PENALTY = /\b(?:no|without (?:a |any )?)(?:late )?penalt(?:y|ies)\b|\baccepted (?:at|for) full credit\b/;

// "allowed to turn it in up to 2 days late": accepted late, no penalty given.
const LATE_WINDOW = new RegExp(String.raw`\bup to\s+${DURATION}\s+late\b`);

/** Reads the syllabus's late-work text into rules the ranking can use. */
export function parseLatePolicy(lateWork: string | null | undefined): LatePolicy {
  const raw = lateWork?.trim();
  if (!raw) return { kind: 'unknown' };

  // Rules about one kind of work are applied per assignment
  // (see latePolicyFor), not to the whole class.
  const text = withoutKindRules(normalize(raw), kindsNotAcceptedLate(raw));
  const perDay = findPerDay(text);
  const flat = findFlat(text);

  if (perDay !== null || flat !== null) {
    return {
      kind: 'penalty',
      perDay: perDay ?? 0,
      flat: flat ?? 0,
      maxDays: findMaxDays(text),
    };
  }

  // Checked after penalties: "10% per day; not accepted after 3 days" is a
  // penalty with a limit, not "not accepted".
  if (NO_PENALTY.test(text)) {
    return { kind: 'penalty', perDay: 0, flat: 0, maxDays: findMaxDays(text) };
  }

  if (NOT_ACCEPTED.test(text)) return { kind: 'not_accepted' };

  const window = text.match(LATE_WINDOW);
  if (window) {
    return { kind: 'penalty', perDay: 0, flat: 0, maxDays: toDays(Number(window[1]), window[2]) };
  }

  return { kind: 'unknown' };
}

/**
 * The late policy for one assignment: "not accepted" when the syllabus says
 * its kind of work is never accepted late, otherwise the class's general rule.
 */
export function latePolicyFor(
  assignment: { title: string; kind: string | null },
  lateWork: string | null | undefined,
): LatePolicy {
  const text = describe(assignment);
  // Every word must match: "lab reports" covers "Lab 3 Report", not "Post-lab 3".
  const excluded = kindsNotAcceptedLate(lateWork).some((kind) =>
    singularWords(kind).every((word) => fitsTopic(text, [word])),
  );

  return excluded ? { kind: 'not_accepted' } : parseLatePolicy(lateWork);
}

/** Whole days late, counting any part of a day (1 hour late = 1 day). */
export function daysLate(dueAt: Date | null, now: Date): number {
  if (!dueAt || dueAt >= now) return 0;

  return Math.ceil((now.getTime() - dueAt.getTime()) / DAY_MS);
}

/** Fraction of the assignment still earnable when turned in now, 0-1. */
export function earnableFraction(policy: LatePolicy, late: number): number {
  if (late <= 0) return 1;

  switch (policy.kind) {
    case 'unknown':
      return UNKNOWN_POLICY_EARNABLE;
    case 'not_accepted':
      return 0;
    case 'penalty':
      if (policy.maxDays !== null && late > policy.maxDays) return 0;
      return Math.max(0, 1 - policy.flat - policy.perDay * late);
  }
}

// ---------- Share of the grade ----------

// Words that put an assignment in a grading category, by category keyword.
const CATEGORY_WORDS: Record<string, string[]> = {
  exam: ['exam', 'midterm', 'final', 'test'],
  midterm: ['midterm'],
  final: ['final'],
  test: ['test', 'exam'],
  quiz: ['quiz'],
  homework: ['homework', 'hw', 'problem set', 'pset', 'assignment', 'worksheet', 'exercise'],
  assignment: ['assignment', 'homework', 'hw', 'worksheet'],
  lab: ['lab'],
  project: ['project'],
  paper: ['paper', 'essay', 'report', 'writing'],
  essay: ['essay', 'paper', 'writing'],
  writing: ['writing', 'essay', 'paper', 'report'],
  discussion: ['discussion', 'forum', 'post', 'reply', 'response'],
  participation: ['participation', 'attendance', 'discussion'],
  presentation: ['presentation'],
  reading: ['reading', 'response'],
  journal: ['journal', 'reflection'],
  reflection: ['reflection', 'journal'],
};

// Cautious guesses of a single assignment's share of the grade, when the
// syllabus has no grading details. Same idea as Claude's instruction.
const KIND_ESTIMATES: [RegExp, number][] = [
  [/\bfinal (?:exam|project|paper)\b|\bfinal\b/, 20],
  [/\bmidterm\b|\bexam\b|\btest\b/, 15],
  [/\bproject\b|\bpresentation\b/, 10],
  [/\bpaper\b|\bessay\b|\breport\b/, 8],
  [/\blab\b/, 4],
  [/\bquiz\b/, 3],
  [/\bhomework\b|\bhw\b|\bassignment\b|\bproblem set\b|\bworksheet\b/, 2],
  [/\bdiscussion\b|\bforum\b|\bpost\b|\breflection\b|\bjournal\b/, 1],
];
const DEFAULT_ESTIMATE = 2;

const describe = (a: { title: string; kind: string | null }) =>
  ` ${[a.title, a.kind].filter(Boolean).join(' ').toLowerCase().replace(/[_-]/g, ' ')} `;

/** "Lab Reports" → ["lab", "report"], "Quizzes" → ["quiz"]. */
function singularWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z ]/g, ' ')
    .split(' ')
    .map((word) => word.replace(/(?:zes|ses|s)$/, (end) => (end === 'zes' ? '' : end === 'ses' ? 's' : '')))
    .filter(Boolean);
}

// Words in category names that say nothing about the kind of work.
const STOP_WORDS = new Set([
  'and', 'the', 'of', 'for', 'in', 'on', 'a', 'an', 'to', 'class', 'person', 'online',
  'comprehensive', 'cumulative', 'other', 'misc', 'miscellaneou', 'all', 'weekly', 'daily',
]);

// A category named after one of these is a better match than a broader one:
// "Final Exam" belongs in "Comprehensive Final" before "Exams".
const SPECIFIC_WORDS: Record<string, number> = { final: 3, midterm: 2 };

/** The category's own words, without filler: "Exams 1, 2, and 3" → ["exam"]. */
function ownWords(title: string): string[] {
  return singularWords(title).filter((word) => !STOP_WORDS.has(word) && !/^\d+$/.test(word));
}

function topicWords(title: string): string[] {
  return [...new Set(ownWords(title).flatMap((word) => CATEGORY_WORDS[word] ?? [word]))];
}

function fitsTopic(text: string, words: string[]): boolean {
  // A number may follow straight on ("HW9", "Lab3"); another letter may not.
  return words.some((word) => new RegExp(`\\b${word}(?:s|es|zes)?(?![a-z])`).test(text));
}

/**
 * How well an assignment fits a category, 0 for not at all. Words in the
 * category's own name count more than related words ("HW" fits "Homework").
 */
function topicScore(text: string, title: string): number {
  const own = ownWords(title).filter((word) => fitsTopic(text, [word]));
  if (own.length > 0) return 10 + own.reduce((sum, word) => sum + (SPECIFIC_WORDS[word] ?? 1), 0);

  return fitsTopic(text, topicWords(title)) ? 1 : 0;
}

/** The category an assignment fits best, or null if none. */
function bestTopic<T extends { title: string }>(text: string, topics: T[]): T | null {
  let best: T | null = null;
  let bestScore = 0;

  for (const topic of topics) {
    const score = topicScore(text, topic.title);
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }

  return best;
}

export type GradeShare = {
  percent: number;
  category: string | null;
};

/** An assignment's likely share of its class's final grade, 0-100. */
export function estimateGradeShare(
  assignment: AssignmentToRank,
  syllabus: ClassSyllabus | undefined,
): GradeShare {
  const text = describe(assignment);

  if (syllabus?.gradingMethod === 'weighted_categories') {
    const weighted = syllabus.topics.filter((topic) => topic.percentage !== null);
    const topic = bestTopic(text, weighted);

    if (topic) {
      // Without a count in the syllabus, count the class's assignments that
      // fit this category best (so "Final Exam" isn't also counted in "Exams").
      const count =
        topic.totalCount ??
        syllabus.classAssignments.filter((a) => bestTopic(describe(a), weighted) === topic).length;

      return { percent: topic.percentage! / Math.max(1, count), category: topic.title };
    }
  }

  if (syllabus?.gradingMethod === 'points' && assignment.pointsPossible) {
    const total = syllabus.classAssignments.reduce((sum, a) => sum + (a.pointsPossible ?? 0), 0);
    if (total > 0) return { percent: (assignment.pointsPossible / total) * 100, category: null };
  }

  const estimate = KIND_ESTIMATES.find(([pattern]) => pattern.test(text));
  return { percent: estimate ? estimate[1] : DEFAULT_ESTIMATE, category: null };
}

// ---------- Ranking ----------

const round = (value: number) => Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;

function syllabusFor(assignment: AssignmentToRank, syllabi: ClassSyllabus[]) {
  return syllabi.find((s) => s.courseId === assignment.courseId);
}

function classLabel(syllabus: ClassSyllabus | undefined): string {
  return syllabus?.courseCode || syllabus?.courseName || 'class';
}

function formatPercent(value: number): string {
  if (value >= 10) return `${Math.round(value)}%`;
  return `${Number(value.toFixed(1))}%`;
}

/** One sentence for the student about why the top assignment matters most. */
export function describeTopPick(
  assignment: AssignmentToRank,
  impact: AssignmentImpact,
  syllabus: ClassSyllabus | undefined,
  now: Date,
): string {
  const grade = `your ${classLabel(syllabus)} grade`;

  if (daysLate(assignment.dueAt, now) > 0) {
    return impact.lateAdjustedPercent > 0
      ? `${assignment.title} is late, but you can still recover about ${formatPercent(impact.lateAdjustedPercent)} of ${grade} by turning it in today.`
      : `${assignment.title} can no longer earn credit, so focus on what's next.`;
  }

  return `${assignment.title} is worth about ${formatPercent(impact.percentOfGrade)} of ${grade}.`;
}

/**
 * Orders assignments by how much grade the student can still recover by
 * doing each now, most first. Uses `estimates` (Claude's) for weights and
 * categories when given, otherwise estimates them here. The late policy is
 * applied here whenever it can be read; when it can't, Claude's late-adjusted
 * figure is kept, or a moderate penalty is assumed.
 *
 * `assignments` should be soonest due first: that order breaks ties.
 */
export function rankByGradeImpact(
  assignments: AssignmentToRank[],
  syllabi: ClassSyllabus[],
  now: Date,
  estimates?: { assignments: AssignmentImpact[]; mostImpactfulId: string; reason: string | null },
): ImpactRanking | null {
  const fromClaude = new Map((estimates?.assignments ?? []).map((a) => [a.id, a]));

  const scored = assignments.map((assignment, order) => {
    const syllabus = syllabusFor(assignment, syllabi);
    const claude = fromClaude.get(assignment.id);
    const share = claude
      ? { percent: claude.percentOfGrade, category: claude.gradingCategory }
      : estimateGradeShare(assignment, syllabus);

    const policy = latePolicyFor(assignment, syllabus?.lateWork);
    const late = daysLate(assignment.dueAt, now);
    const recoverable =
      policy.kind === 'unknown' && claude && late > 0
        ? claude.lateAdjustedPercent
        : share.percent * earnableFraction(policy, late);

    const impact: AssignmentImpact = {
      id: assignment.id,
      gradingCategory: share.category,
      percentOfGrade: round(share.percent),
      lateAdjustedPercent: round(Math.min(recoverable, share.percent)),
    };

    return { assignment, syllabus, impact, order };
  });

  if (scored.length === 0) return null;

  scored.sort((a, b) => {
    const difference = b.impact.lateAdjustedPercent - a.impact.lateAdjustedPercent;
    return Math.abs(difference) > TIE_PERCENT ? difference : a.order - b.order;
  });

  const top = scored[0];

  // Claude's sentence only fits if its pick is still first.
  const reason =
    estimates?.reason && estimates.mostImpactfulId === top.impact.id
      ? estimates.reason
      : describeTopPick(top.assignment, top.impact, top.syllabus, now);

  return {
    mostImpactfulId: top.impact.id,
    reason,
    assignments: scored.map((s) => s.impact),
  };
}
