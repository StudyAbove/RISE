import {
  buildImpactPrompt,
  contextFingerprintSource,
  itemFingerprintSources,
  MAX_ASSIGNMENTS,
  MIN_ASSIGNMENTS,
  readImpactRanking,
  reuseSavedRanking,
  type AssignmentImpact,
  type AssignmentToRank,
  type ClassSyllabus,
} from '../impactRequest';
import {
  MAX_AI_RANKING_ASSIGNMENTS,
  MIN_AI_RANKING_ASSIGNMENTS,
} from '../../../../src/features/studyPlan/utils/mostImpactful';

const now = new Date('2026-11-09T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const bio: ClassSyllabus = {
  courseId: 'bio',
  courseName: 'Intro Biology',
  courseCode: 'BIO 101',
  gradingMethod: 'weighted_categories',
  lateWork: 'Late labs lose 10% per day. Exams cannot be made up.',
  topics: [
    { title: 'Exams', percentage: 50, totalCount: 2 },
    { title: 'Labs', percentage: 30, totalCount: null },
  ],
  classAssignments: [
    { title: 'Lab 1', kind: 'lab', pointsPossible: 20 },
    { title: 'Midterm', kind: 'exam', pointsPossible: null },
  ],
};

const noSyllabus: ClassSyllabus = {
  courseId: 'hist',
  courseName: 'World History',
  courseCode: null,
  gradingMethod: null,
  lateWork: null,
  topics: [],
  classAssignments: [],
};

const lab: AssignmentToRank = {
  id: 'a1',
  courseId: 'bio',
  title: 'Lab 1',
  description: 'Write up the osmosis lab.',
  kind: 'lab',
  dueAt: new Date(now.getTime() - 2 * DAY_MS),
  pointsPossible: 20,
};

const essay: AssignmentToRank = {
  id: 'a2',
  courseId: 'hist',
  title: 'Essay',
  description: null,
  kind: 'paper',
  dueAt: new Date('2026-11-13T00:30:00Z'),
  pointsPossible: null,
};

describe('ranking limits', () => {
  it('match the app', () => {
    expect(MIN_ASSIGNMENTS).toBe(MIN_AI_RANKING_ASSIGNMENTS);
    expect(MAX_ASSIGNMENTS).toBe(MAX_AI_RANKING_ASSIGNMENTS);
  });
});

describe('buildImpactPrompt', () => {
  const prompt = buildImpactPrompt([lab, essay], [bio, noSyllabus], now);

  it('includes grading categories, counts and the late-work policy', () => {
    expect(prompt).toContain('class: BIO 101 - Intro Biology');
    expect(prompt).toContain('- category: Exams (50%, 2 total)');
    expect(prompt).toContain('- category: Labs (30%)');
    expect(prompt).toContain('late work policy: Late labs lose 10% per day.');
    expect(prompt).toContain('- Lab 1 (lab, 20 pts)');
  });

  it('says when a class has no syllabus', () => {
    expect(prompt).toContain('class: World History\nsyllabus: not available');
    expect(prompt).toContain('late work policy: not given');
  });

  it('describes how overdue or far off each assignment is, in whole days', () => {
    expect(prompt).toContain('Today is 2026-11-09.');
    expect(prompt).toContain('id: a1\ntitle: Lab 1\nclass: BIO 101\nstatus: overdue by 2 days');
    expect(prompt).toContain('status: due in 4 days');
    expect(prompt).toContain('instructions: Write up the osmosis lab.');
  });

  it('adds up class points for points-based grading', () => {
    const points = buildImpactPrompt([lab], [{ ...bio, gradingMethod: 'points', topics: [] }], now);

    expect(points).toContain('total points in class: 20');
  });
});

describe('readImpactRanking', () => {
  const ids = ['a1', 'a2', 'a3'];

  it("keeps Claude's order, and the first is the most impactful", () => {
    const ranking = readImpactRanking(
      {
        ranking: [
          { id: 'a2', grading_category: 'Exams', percent_of_grade: 25, late_adjusted_percent: 25 },
          { id: 'a1', grading_category: 'Labs', percent_of_grade: 3, late_adjusted_percent: 2.4 },
        ],
        reason: '  The midterm is worth about 25% of your grade. ',
      },
      ids,
    );

    expect(ranking).toEqual({
      mostImpactfulId: 'a2',
      reason: 'The midterm is worth about 25% of your grade.',
      assignments: [
        { id: 'a2', gradingCategory: 'Exams', percentOfGrade: 25, lateAdjustedPercent: 25 },
        { id: 'a1', gradingCategory: 'Labs', percentOfGrade: 3, lateAdjustedPercent: 2.4 },
      ],
    });
  });

  it('drops unknown, duplicate and invalid answers, and clamps percentages', () => {
    const ranking = readImpactRanking(
      {
        ranking: [
          { id: 'other', grading_category: null, percent_of_grade: 50, late_adjusted_percent: 50 },
          { id: 'a1', grading_category: ' ', percent_of_grade: 140, late_adjusted_percent: 150 },
          { id: 'a1', grading_category: null, percent_of_grade: 1, late_adjusted_percent: 1 },
          { id: 'a2', grading_category: null, percent_of_grade: 'lots', late_adjusted_percent: 5 },
          { id: 'a3', grading_category: null, percent_of_grade: 10, late_adjusted_percent: 40 },
        ],
        reason: '',
      },
      ids,
    );

    expect(ranking).toEqual({
      mostImpactfulId: 'a1',
      reason: null,
      assignments: [
        { id: 'a1', gradingCategory: null, percentOfGrade: 100, lateAdjustedPercent: 100 },
        // Late-adjusted can't be more than the full value.
        { id: 'a3', gradingCategory: null, percentOfGrade: 10, lateAdjustedPercent: 10 },
      ],
    });
  });

  it('returns null when nothing usable came back', () => {
    expect(readImpactRanking({}, ids)).toBeNull();
    expect(
      readImpactRanking(
        { ranking: [{ id: 'x', grading_category: null, percent_of_grade: 5, late_adjusted_percent: 5 }] },
        ids,
      ),
    ).toBeNull();
  });
});

describe('fingerprints', () => {
  const homework: AssignmentToRank = {
    id: 'hw',
    courseId: 'bio',
    title: 'Homework 5',
    description: null,
    kind: 'homework',
    dueAt: new Date('2026-11-12T23:59:00Z'),
    pointsPossible: 10,
  };
  const items = (assignments: AssignmentToRank[], syllabi: ClassSyllabus[], at = now) =>
    itemFingerprintSources(assignments, syllabi, at);

  it('stay the same through the day', () => {
    const morning = new Date('2026-11-09T00:05:00Z');
    const night = new Date('2026-11-09T23:55:00Z');

    expect(contextFingerprintSource('m', morning)).toBe(contextFingerprintSource('m', night));
    expect(items([homework], [bio], morning)).toEqual(items([homework], [bio], night));
  });

  it('change the context with the day or the model', () => {
    const base = contextFingerprintSource('m', now);

    expect(contextFingerprintSource('m', new Date('2026-11-10T12:00:00Z'))).not.toBe(base);
    expect(contextFingerprintSource('other', now)).not.toBe(base);
  });

  it("don't change one assignment when another is finished", () => {
    expect(items([homework, lab], [bio]).hw).toBe(items([homework], [bio]).hw);
  });

  it('change an assignment when it, or its class, changes', () => {
    const base = items([homework], [bio]).hw;

    expect(items([{ ...homework, title: 'Homework 5 (revised)' }], [bio]).hw).not.toBe(base);
    expect(items([homework], [{ ...bio, lateWork: 'No late work.' }]).hw).not.toBe(base);
    expect(
      items([homework], [
        { ...bio, classAssignments: [...bio.classAssignments, { title: 'Lab 2', kind: 'lab', pointsPossible: 20 }] },
      ]).hw,
    ).not.toBe(base);
  });

  it('change an assignment the moment it goes overdue', () => {
    const due = { ...homework, dueAt: new Date('2026-11-09T15:00:00Z') };

    expect(items([due], [bio], new Date('2026-11-09T14:59:00Z')).hw).not.toBe(
      items([due], [bio], new Date('2026-11-09T15:01:00Z')).hw,
    );
  });
});

describe('reuseSavedRanking', () => {
  const saved: AssignmentImpact[] = [
    { id: 'a1', gradingCategory: 'Exams', percentOfGrade: 25, lateAdjustedPercent: 25 },
    { id: 'a2', gradingCategory: 'Labs', percentOfGrade: 5, lateAdjustedPercent: 5 },
    { id: 'a3', gradingCategory: null, percentOfGrade: 2, lateAdjustedPercent: 2 },
    { id: 'a4', gradingCategory: null, percentOfGrade: 1, lateAdjustedPercent: 1 },
  ];
  const row = {
    context_fingerprint: 'ctx',
    item_fingerprints: { a1: 'h1', a2: 'h2', a3: 'h3', a4: 'h4' },
    reason: 'The midterm is worth 25% of your grade.',
    reason_assignment_id: 'a1',
    assignments: saved,
  };

  it('reuses the whole list when nothing changed', () => {
    expect(reuseSavedRanking(row, 'ctx', { a1: 'h1', a2: 'h2', a3: 'h3', a4: 'h4' })).toEqual({
      mostImpactfulId: 'a1',
      reason: 'The midterm is worth 25% of your grade.',
      assignments: saved,
    });
  });

  it('moves down the list as assignments are finished, dropping the old reason', () => {
    const ranking = reuseSavedRanking(row, 'ctx', { a3: 'h3', a2: 'h2', a4: 'h4' });

    expect(ranking).toEqual({
      mostImpactfulId: 'a2',
      reason: null,
      assignments: [saved[1], saved[2], saved[3]],
    });
  });

  it('asks again when the day or model changed', () => {
    expect(reuseSavedRanking(row, 'new-ctx', { a1: 'h1', a2: 'h2', a3: 'h3' })).toBeNull();
  });

  it('asks again when an assignment is new or changed', () => {
    expect(reuseSavedRanking(row, 'ctx', { a1: 'h1', a2: 'h2', a5: 'h5' })).toBeNull();
    expect(reuseSavedRanking(row, 'ctx', { a1: 'h1', a2: 'changed', a3: 'h3' })).toBeNull();
  });

  it('asks again when the saved row is unusable', () => {
    const current = { a1: 'h1', a2: 'h2', a3: 'h3' };

    expect(reuseSavedRanking({ ...row, assignments: {} }, 'ctx', current)).toBeNull();
    expect(reuseSavedRanking({ ...row, item_fingerprints: null }, 'ctx', current)).toBeNull();
    // Fingerprints match but the list lost an entry.
    expect(reuseSavedRanking({ ...row, assignments: [saved[0], saved[2]] }, 'ctx', current)).toBeNull();
  });
});
