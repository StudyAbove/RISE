import {
  buildImpactPrompt,
  MAX_ASSIGNMENTS,
  MIN_ASSIGNMENTS,
  readImpactRanking,
  type AssignmentToRank,
  type ClassSyllabus,
} from '../impactRequest';
import {
  MAX_AI_RANKING_ASSIGNMENTS,
  MIN_AI_RANKING_ASSIGNMENTS,
} from '../../../../src/features/studyPlan/utils/mostImpactful';

const now = new Date('2026-11-09T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

describe('ranking limits', () => {
  it('match the app', () => {
    expect(MIN_ASSIGNMENTS).toBe(MIN_AI_RANKING_ASSIGNMENTS);
    expect(MAX_ASSIGNMENTS).toBe(MAX_AI_RANKING_ASSIGNMENTS);
  });
});

describe('buildImpactPrompt', () => {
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

  const assignments: AssignmentToRank[] = [
    {
      id: 'a1',
      courseId: 'bio',
      title: 'Lab 1',
      description: 'Write up the osmosis lab.',
      kind: 'lab',
      dueAt: new Date(now.getTime() - 2 * DAY_MS),
      pointsPossible: 20,
    },
    {
      id: 'a2',
      courseId: 'hist',
      title: 'Essay',
      description: null,
      kind: 'paper',
      dueAt: new Date(now.getTime() + 3.5 * DAY_MS),
      pointsPossible: null,
    },
  ];

  const prompt = buildImpactPrompt(assignments, [bio, noSyllabus], now);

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

  it('describes how overdue or far off each assignment is', () => {
    expect(prompt).toContain('id: a1\ntitle: Lab 1\nclass: BIO 101\nstatus: overdue by 2 days');
    expect(prompt).toContain('status: due in 3.5 days');
    expect(prompt).toContain('instructions: Write up the osmosis lab.');
  });

  it('adds up class points for points-based grading', () => {
    const points = buildImpactPrompt(
      [assignments[0]],
      [{ ...bio, gradingMethod: 'points', topics: [] }],
      now,
    );

    expect(points).toContain('total points in class: 20');
  });
});

describe('readImpactRanking', () => {
  const ids = ['a1', 'a2', 'a3'];

  it("keeps Claude's pick and reason", () => {
    const ranking = readImpactRanking(
      {
        assignments: [
          { id: 'a1', grading_category: 'Labs', percent_of_grade: 3, late_adjusted_percent: 2.4 },
          { id: 'a2', grading_category: 'Exams', percent_of_grade: 25, late_adjusted_percent: 25 },
        ],
        most_impactful_id: 'a2',
        reason: '  The midterm is worth about 25% of your grade. ',
      },
      ids,
    );

    expect(ranking).toEqual({
      mostImpactfulId: 'a2',
      reason: 'The midterm is worth about 25% of your grade.',
      assignments: [
        { id: 'a1', gradingCategory: 'Labs', percentOfGrade: 3, lateAdjustedPercent: 2.4 },
        { id: 'a2', gradingCategory: 'Exams', percentOfGrade: 25, lateAdjustedPercent: 25 },
      ],
    });
  });

  it('drops unknown, duplicate and invalid answers, and clamps percentages', () => {
    const ranking = readImpactRanking(
      {
        assignments: [
          { id: 'other', grading_category: null, percent_of_grade: 50, late_adjusted_percent: 50 },
          { id: 'a1', grading_category: ' ', percent_of_grade: 140, late_adjusted_percent: 150 },
          { id: 'a1', grading_category: null, percent_of_grade: 1, late_adjusted_percent: 1 },
          { id: 'a2', grading_category: null, percent_of_grade: 'lots', late_adjusted_percent: 5 },
          { id: 'a3', grading_category: null, percent_of_grade: 10, late_adjusted_percent: 40 },
        ],
        most_impactful_id: 'a1',
        reason: 'Big one.',
      },
      ids,
    );

    expect(ranking?.assignments).toEqual([
      { id: 'a1', gradingCategory: null, percentOfGrade: 100, lateAdjustedPercent: 100 },
      // Late-adjusted can't be more than the full value.
      { id: 'a3', gradingCategory: null, percentOfGrade: 10, lateAdjustedPercent: 10 },
    ]);
  });

  it('picks the most earnable grade when Claude picks something it was not asked about', () => {
    const ranking = readImpactRanking(
      {
        assignments: [
          { id: 'a1', grading_category: null, percent_of_grade: 20, late_adjusted_percent: 0 },
          { id: 'a2', grading_category: null, percent_of_grade: 8, late_adjusted_percent: 8 },
          { id: 'a3', grading_category: null, percent_of_grade: 8, late_adjusted_percent: 8 },
        ],
        most_impactful_id: 'someone-else',
        reason: 'Ignored.',
      },
      ids,
    );

    // a1 is worth more but can't be turned in late; a2 wins the tie by order.
    expect(ranking?.mostImpactfulId).toBe('a2');
    expect(ranking?.reason).toBeNull();
  });

  it('returns null when nothing usable came back', () => {
    expect(readImpactRanking({}, ids)).toBeNull();
    expect(
      readImpactRanking(
        { assignments: [{ id: 'x', grading_category: null, percent_of_grade: 5, late_adjusted_percent: 5 }] },
        ids,
      ),
    ).toBeNull();
  });
});
