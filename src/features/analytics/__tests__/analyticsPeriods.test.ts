import type { StudySessionRecord } from '../../../repositories/studySessionsRepository';
import { COURSE_COLORS } from '../../../theme/courseColors';
import { getPeriodRange, summarizeAnalytics } from '../utils/analyticsPeriods';

// Sunday, November 15, 2026, 6 PM; the week began Monday, November 9.
const NOW = new Date(2026, 10, 15, 18, 0);

const bio = { id: 'bio', code: 'BIO 200', name: 'Biology', color: 'sage' };
const cecs = { id: 'cecs', code: 'CECS 491B', name: 'Senior Project', color: 'sunbeam' };

function session(startedAt: Date, minutes: number, course: StudySessionRecord['course'] = null) {
  return { startedAt, focusedSeconds: minutes * 60, course };
}

describe('getPeriodRange (#29)', () => {
  it('labels the week Monday to Sunday and compares with last week up to now', () => {
    const range = getPeriodRange('week', NOW);

    expect(range.label).toBe('Nov 9 – Nov 15');
    expect(range.current).toEqual({ start: new Date(2026, 10, 9), end: NOW });
    expect(range.previous).toEqual({
      start: new Date(2026, 10, 2),
      end: new Date(2026, 10, 8, 18, 0),
    });
  });

  it('labels the month by name and compares with last month up to the same day', () => {
    const range = getPeriodRange('month', NOW);

    expect(range.label).toBe('November 2026');
    expect(range.previous).toEqual({
      start: new Date(2026, 9, 1),
      end: new Date(2026, 9, 15, 18, 0),
    });
  });

  it('counts everything for Total, with nothing to compare with', () => {
    expect(getPeriodRange('total', NOW)).toEqual({
      current: null,
      previous: null,
      label: 'All time',
      previousName: null,
    });
  });
});

describe('summarizeAnalytics (#29)', () => {
  const sessions = [
    session(new Date(2026, 9, 20), 60, bio), // last month
    session(new Date(2026, 10, 3), 120, bio), // last week, before Sunday 6 PM
    session(new Date(2026, 10, 8, 20), 600, bio), // last week, after Sunday 6 PM
    session(new Date(2026, 10, 10), 90, cecs),
    session(new Date(2026, 10, 12), 30, bio),
    session(new Date(2026, 10, 14), 20),
  ];
  const completions = [
    new Date(2026, 10, 4),
    new Date(2026, 10, 10),
    new Date(2026, 10, 11),
    new Date(2026, 10, 15, 9),
  ];

  it("totals this week and compares with last week so far", () => {
    const summary = summarizeAnalytics('week', NOW, sessions, completions);

    expect(summary.completedCount).toBe(3);
    expect(summary.completedChange).toEqual({ direction: 'up', text: '+2 from last week' });
    // 2h 20m over the 7 days so far, against 2h last week.
    expect(summary.averageStudySeconds).toBe(20 * 60);
    expect(summary.averageStudyChange).toEqual({ direction: 'up', text: '+18% from last week' });
  });

  it('splits study time by class, most first, with time not tied to a class last', () => {
    const { timeByClass } = summarizeAnalytics('week', NOW, sessions, completions);

    expect(timeByClass).toEqual([
      { key: 'cecs', label: 'CECS 491B', color: COURSE_COLORS.sunbeam.color, seconds: 90 * 60 },
      { key: 'bio', label: 'BIO 200', color: COURSE_COLORS.sage.color, seconds: 30 * 60 },
      { key: 'other', label: 'Other', color: expect.any(String), seconds: 20 * 60 },
    ]);
  });

  it('compares the month with last month so far', () => {
    const summary = summarizeAnalytics('month', NOW, sessions, completions);

    expect(summary.completedCount).toBe(4);
    // 14h 20m over the 15 days so far this month.
    expect(summary.averageStudySeconds).toBe((860 * 60) / 15);
    expect(summary.averageStudyChange?.text).toBe('+57m from last month');
  });

  it('counts everything for Total without a comparison', () => {
    const summary = summarizeAnalytics('total', NOW, sessions, completions);

    expect(summary.completedCount).toBe(4);
    // Averaged from the first session, October 20, through today: 27 days.
    expect(summary.averageStudySeconds).toBe((920 * 60) / 27);
    expect(summary.completedChange).toBeNull();
    expect(summary.averageStudyChange).toBeNull();
  });

  it('shows drops and no change', () => {
    const summary = summarizeAnalytics(
      'week',
      NOW,
      [session(new Date(2026, 10, 3), 60), session(new Date(2026, 10, 10), 45)],
      [],
    );

    expect(summary.averageStudyChange).toEqual({ direction: 'down', text: '−25% from last week' });
    expect(summary.completedChange).toEqual({ direction: 'same', text: 'Same as last week' });
  });

  it('shows the daily time added when there was none to compare with', () => {
    const summary = summarizeAnalytics('week', NOW, [session(new Date(2026, 10, 10), 45)], []);

    expect(summary.averageStudyChange).toEqual({ direction: 'up', text: '+6m from last week' });
  });
});
