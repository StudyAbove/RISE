import {
  daysLate,
  earnableFraction,
  estimateGradeShare,
  kindsNotAcceptedLate,
  latePolicyFor,
  parseLatePolicy,
  rankByGradeImpact,
  UNKNOWN_POLICY_EARNABLE,
} from '../gradeImpact';
import type { AssignmentImpact, AssignmentToRank, ClassSyllabus } from '../impactRequest';

const now = new Date('2026-11-09T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(now.getTime() + days * DAY_MS);

function assignment(overrides: Partial<AssignmentToRank>): AssignmentToRank {
  return {
    id: 'a',
    courseId: 'psy',
    title: 'Homework 1',
    description: null,
    kind: null,
    dueAt: daysFromNow(2),
    pointsPossible: null,
    ...overrides,
  };
}

function syllabus(overrides: Partial<ClassSyllabus>): ClassSyllabus {
  return {
    courseId: 'psy',
    courseName: 'Intro to Psychology',
    courseCode: 'PSY 100',
    gradingMethod: 'weighted_categories',
    lateWork: null,
    topics: [],
    classAssignments: [],
    ...overrides,
  };
}

describe('parseLatePolicy', () => {
  it('reads a per-day penalty with a limit', () => {
    expect(parseLatePolicy('Late assignments lose 10% per day, up to three days.')).toEqual({
      kind: 'penalty',
      perDay: 0.1,
      flat: 0,
      maxDays: 3,
    });
  });

  it('treats "not accepted after N days" as the limit of a penalty, not "never accepted"', () => {
    expect(
      parseLatePolicy('5 percent is deducted each day. Late work will not be accepted after 1 week.'),
    ).toEqual({ kind: 'penalty', perDay: 0.05, flat: 0, maxDays: 7 });
  });

  it('reads a flat penalty', () => {
    expect(parseLatePolicy('Late work receives a 20% penalty.')).toEqual({
      kind: 'penalty',
      perDay: 0,
      flat: 0.2,
      maxDays: null,
    });
  });

  it('reads "half credit" and "N% credit"', () => {
    expect(parseLatePolicy('Late homework is worth half credit.')).toMatchObject({ flat: 0.5 });
    expect(parseLatePolicy('Late labs can earn up to 70% of the points.')).toMatchObject({ flat: 0.3 });
  });

  it('reads a weekly penalty as a daily one', () => {
    expect(parseLatePolicy('Papers lose 14% per week late.')).toMatchObject({ perDay: 0.02 });
  });

  it('reads a letter grade per day as about 10%', () => {
    expect(parseLatePolicy('Late papers drop one letter grade per day.')).toMatchObject({ perDay: 0.1 });
  });

  it('reads a limit in hours', () => {
    expect(parseLatePolicy('10% off per day, accepted for up to 48 hours.')).toMatchObject({ maxDays: 2 });
  });

  it('reads "no late work" and "will not be accepted" as not accepted', () => {
    expect(parseLatePolicy('No late work.')).toEqual({ kind: 'not_accepted' });
    expect(parseLatePolicy('Late assignments will not be accepted.')).toEqual({ kind: 'not_accepted' });
    expect(parseLatePolicy("Late submissions can't be accepted.")).toEqual({ kind: 'not_accepted' });
  });

  it('treats "late quizzes can\'t be accepted" as a rule for quizzes only', () => {
    const policy = "Late quizzes can't be accepted.";

    expect(parseLatePolicy(policy)).toEqual({ kind: 'unknown' });
    expect(latePolicyFor({ title: 'Quiz 4', kind: 'quiz' }, policy)).toEqual({ kind: 'not_accepted' });
  });

  it('reads late work without a penalty', () => {
    expect(parseLatePolicy('Late work is accepted without penalty until the end of the unit.')).toEqual({
      kind: 'penalty',
      perDay: 0,
      flat: 0,
      maxDays: null,
    });
  });

  it('reads "up to N days late" as accepted until then, with no penalty', () => {
    expect(parseLatePolicy('You will be allowed to turn it in up to two days late.')).toEqual({
      kind: 'penalty',
      perDay: 0,
      flat: 0,
      maxDays: 2,
    });
  });

  it('leaves rules about one kind of work out of the general policy', () => {
    expect(
      parseLatePolicy('Turn it in up to two days late. No late lab reports are accepted.'),
    ).toEqual({ kind: 'penalty', perDay: 0, flat: 0, maxDays: 2 });
  });

  it("is unknown when there's no policy or it can't be read", () => {
    expect(parseLatePolicy(null)).toEqual({ kind: 'unknown' });
    expect(parseLatePolicy('   ')).toEqual({ kind: 'unknown' });
    expect(parseLatePolicy('Talk to me if you need more time.')).toEqual({ kind: 'unknown' });
  });
});

describe('kindsNotAcceptedLate and latePolicyFor', () => {
  // A real syllabus (BIO 207): post-labs can be 2 days late, lab reports can't.
  const bio =
    'If you miss the Friday 5pm due date, you will be allowed to turn it in up to two days late.  ... ' +
    'Post-lab assignment will remain open for two additional days after your lab section closes. ... ' +
    'Unstamped / Unstapled reports cannot be turned in for credit and will receive a 0. ' +
    'No late lab reports are accepted.';

  it('finds the kinds of work never accepted late', () => {
    expect(kindsNotAcceptedLate(bio)).toEqual(['lab reports']);
    expect(kindsNotAcceptedLate('Late quizzes will not be accepted.')).toEqual(['quizzes']);
    expect(kindsNotAcceptedLate('No late work.')).toEqual([]);
  });

  it('applies a kind rule only to that kind of work', () => {
    expect(latePolicyFor({ title: 'Lab 3 Report', kind: null }, bio)).toEqual({ kind: 'not_accepted' });
    expect(latePolicyFor({ title: 'Post-lab 3', kind: null }, bio)).toEqual({
      kind: 'penalty',
      perDay: 0,
      flat: 0,
      maxDays: 2,
    });
  });

  it('reads an extension "without penalty" as no penalty (MATH 224)', () => {
    const math =
      'If you cannot finish a homework assignment on time, you can request an extension without penalty ' +
      'for any work that is completed after the original deadline.';

    expect(latePolicyFor({ title: 'HW 7', kind: null }, math)).toEqual({
      kind: 'penalty',
      perDay: 0,
      flat: 0,
      maxDays: null,
    });
  });
});

describe('daysLate', () => {
  it('counts any part of a day as a day', () => {
    expect(daysLate(new Date(now.getTime() - 60 * 60 * 1000), now)).toBe(1);
    expect(daysLate(daysFromNow(-2), now)).toBe(2);
    expect(daysLate(daysFromNow(-2.1), now)).toBe(3);
  });

  it('is 0 when not due yet or there is no due date', () => {
    expect(daysLate(daysFromNow(1), now)).toBe(0);
    expect(daysLate(null, now)).toBe(0);
  });
});

describe('earnableFraction', () => {
  const policy = parseLatePolicy('Late assignments lose 10% per day, up to three days.');

  it('is everything when not late', () => {
    expect(earnableFraction(policy, 0)).toBe(1);
    expect(earnableFraction({ kind: 'not_accepted' }, 0)).toBe(1);
  });

  it('takes off the penalty for each day late, until the limit', () => {
    expect(earnableFraction(policy, 1)).toBeCloseTo(0.9);
    expect(earnableFraction(policy, 3)).toBeCloseTo(0.7);
    expect(earnableFraction(policy, 4)).toBe(0);
  });

  it('is nothing when late work is not accepted', () => {
    expect(earnableFraction({ kind: 'not_accepted' }, 1)).toBe(0);
  });

  it('assumes a moderate penalty when the policy is unknown', () => {
    expect(earnableFraction({ kind: 'unknown' }, 5)).toBe(UNKNOWN_POLICY_EARNABLE);
  });

  it('never goes below nothing', () => {
    expect(earnableFraction({ kind: 'penalty', perDay: 0.25, flat: 0, maxDays: null }, 10)).toBe(0);
  });
});

describe('estimateGradeShare', () => {
  it('splits a weighted category across its assignments', () => {
    const psy = syllabus({
      topics: [
        { title: 'Exams', percentage: 40, totalCount: 2 },
        { title: 'Quizzes', percentage: 20, totalCount: null },
      ],
      classAssignments: [
        { title: 'Quiz 1', kind: null, pointsPossible: null },
        { title: 'Quiz 2', kind: null, pointsPossible: null },
        { title: 'Quiz 3', kind: null, pointsPossible: null },
        { title: 'Quiz 4', kind: null, pointsPossible: null },
      ],
    });

    expect(estimateGradeShare(assignment({ title: 'Midterm Exam' }), psy)).toEqual({
      percent: 20,
      category: 'Exams',
    });
    expect(estimateGradeShare(assignment({ title: 'Quiz 3' }), psy)).toEqual({
      percent: 5,
      category: 'Quizzes',
    });
  });

  it('picks the best-fitting category and counts its assignments (MATH 224)', () => {
    const math = syllabus({
      courseCode: 'MATH 224',
      topics: [
        { title: 'Comprehensive Final', percentage: 20, totalCount: null },
        { title: 'In-person quizzes', percentage: 15, totalCount: null },
        { title: 'Exams 1, 2, and 3', percentage: 15, totalCount: 3 },
        { title: 'HW', percentage: 10, totalCount: null },
        { title: 'In-class Participation', percentage: 10, totalCount: null },
      ],
      classAssignments: [
        { title: 'exam 1', kind: null, pointsPossible: 100 },
        { title: 'exam 2', kind: null, pointsPossible: 100 },
        { title: 'exam 3', kind: null, pointsPossible: 100 },
        { title: 'final exam', kind: null, pointsPossible: 200 },
        ...Array.from({ length: 10 }, (_, i) => ({ title: `HW${i + 1}`, kind: null, pointsPossible: 15 })),
      ],
    });

    expect(estimateGradeShare(assignment({ title: 'exam 3' }), math)).toEqual({
      percent: 5,
      category: 'Exams 1, 2, and 3',
    });
    expect(estimateGradeShare(assignment({ title: 'final exam' }), math)).toEqual({
      percent: 20,
      category: 'Comprehensive Final',
    });
    expect(estimateGradeShare(assignment({ title: 'HW9 (§13.2, §13.3, §13.4)' }), math)).toEqual({
      percent: 1,
      category: 'HW',
    });
  });

  it('uses points out of the class total', () => {
    const points = syllabus({
      gradingMethod: 'points',
      classAssignments: [
        { title: 'Project', kind: null, pointsPossible: 100 },
        { title: 'HW', kind: null, pointsPossible: 300 },
      ],
    });

    expect(estimateGradeShare(assignment({ pointsPossible: 100 }), points).percent).toBe(25);
  });

  it('makes a cautious guess from the kind of work without grading details', () => {
    expect(estimateGradeShare(assignment({ title: 'Final Exam' }), undefined).percent).toBe(20);
    expect(estimateGradeShare(assignment({ title: 'Discussion post 4' }), undefined).percent).toBe(1);
  });
});

describe('rankByGradeImpact', () => {
  const psy = syllabus({
    lateWork: 'Late assignments lose 10% per day, up to three days.',
    topics: [
      { title: 'Exams', percentage: 40, totalCount: 2 },
      { title: 'Papers', percentage: 30, totalCount: 3 },
      { title: 'Homework', percentage: 10, totalCount: 10 },
    ],
  });

  it('puts the assignment that protects the most grade first', () => {
    const ranking = rankByGradeImpact(
      [
        assignment({ id: 'hw', title: 'Homework 4', dueAt: daysFromNow(0.5) }),
        assignment({ id: 'paper', title: 'Paper 2', dueAt: daysFromNow(1) }),
        assignment({ id: 'exam', title: 'Midterm Exam', dueAt: daysFromNow(3) }),
      ],
      [psy],
      now,
    );

    expect(ranking?.assignments.map((a) => a.id)).toEqual(['exam', 'paper', 'hw']);
    expect(ranking?.mostImpactfulId).toBe('exam');
    expect(ranking?.reason).toBe('Midterm Exam is worth about 20% of your PSY 100 grade.');
  });

  it('counts only what an overdue assignment can still recover', () => {
    const ranking = rankByGradeImpact(
      [
        // Worth 10%, 2 days late: 80% of it is still earnable → 8%.
        assignment({ id: 'late-paper', title: 'Paper 1', dueAt: daysFromNow(-2) }),
        // Worth 10%, 5 days late: past the 3-day limit → nothing.
        assignment({ id: 'too-late', title: 'Paper 0', dueAt: daysFromNow(-5) }),
        // Worth 1%, not due yet.
        assignment({ id: 'hw', title: 'Homework 5', dueAt: daysFromNow(1) }),
      ],
      [psy],
      now,
    );

    expect(ranking?.assignments).toEqual([
      { id: 'late-paper', gradingCategory: 'Papers', percentOfGrade: 10, lateAdjustedPercent: 8 },
      { id: 'hw', gradingCategory: 'Homework', percentOfGrade: 1, lateAdjustedPercent: 1 },
      { id: 'too-late', gradingCategory: 'Papers', percentOfGrade: 10, lateAdjustedPercent: 0 },
    ]);
    expect(ranking?.reason).toBe(
      'Paper 1 is late, but you can still recover about 8% of your PSY 100 grade by turning it in today.',
    );
  });

  it('breaks near ties by the order given (soonest due first)', () => {
    const ranking = rankByGradeImpact(
      [
        assignment({ id: 'first', title: 'Homework 1', dueAt: daysFromNow(1) }),
        assignment({ id: 'second', title: 'Homework 2', dueAt: daysFromNow(2) }),
      ],
      [psy],
      now,
    );

    expect(ranking?.mostImpactfulId).toBe('first');
  });

  it("uses Claude's weights but applies the late policy and order itself", () => {
    const estimates: AssignmentImpact[] = [
      // Claude put this first, but it's 4 days late: past the 3-day limit.
      { id: 'late', gradingCategory: 'Exams', percentOfGrade: 20, lateAdjustedPercent: 14 },
      { id: 'quiz', gradingCategory: 'Quizzes', percentOfGrade: 3, lateAdjustedPercent: 3 },
    ];

    const ranking = rankByGradeImpact(
      [
        assignment({ id: 'late', title: 'Exam retake', dueAt: daysFromNow(-4) }),
        assignment({ id: 'quiz', title: 'Quiz 6', dueAt: daysFromNow(1) }),
      ],
      [psy],
      now,
      { assignments: estimates, mostImpactfulId: 'late', reason: 'The exam retake matters most.' },
    );

    expect(ranking?.assignments.map((a) => [a.id, a.lateAdjustedPercent])).toEqual([
      ['quiz', 3],
      ['late', 0],
    ]);
    // Claude's sentence was about the exam, so it's replaced.
    expect(ranking?.reason).toBe('Quiz 6 is worth about 3% of your PSY 100 grade.');
  });

  it("keeps Claude's late-adjusted figure when the policy can't be read", () => {
    const vague = syllabus({ lateWork: 'Talk to me if you need more time.' });

    const ranking = rankByGradeImpact(
      [assignment({ id: 'late', dueAt: daysFromNow(-1) })],
      [vague],
      now,
      {
        assignments: [{ id: 'late', gradingCategory: null, percentOfGrade: 10, lateAdjustedPercent: 9 }],
        mostImpactfulId: 'late',
        reason: 'Homework 1 is still worth most of its credit.',
      },
    );

    expect(ranking?.assignments[0].lateAdjustedPercent).toBe(9);
    expect(ranking?.reason).toBe('Homework 1 is still worth most of its credit.');
  });

  it('returns null with nothing to rank', () => {
    expect(rankByGradeImpact([], [psy], now)).toBeNull();
  });
});
