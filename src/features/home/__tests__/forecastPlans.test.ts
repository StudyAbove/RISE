import type { CalendarEvent } from '../../../models/CalendarEvent';
import type { Assignment } from '../../../repositories/assignmentsRepository';
import { getEventMinutesByDay } from '../utils/dailyStudyTime';
import { getPlansOn, getWeekHighlights, isOwnPlan, joinNames } from '../utils/forecastPlans';
import { buildWeeklyForecast } from '../utils/weeklyForecast';

// Monday, November 9, 2026 at 9 AM, local time.
const now = new Date(2026, 10, 9, 9, 0);

let nextId = 1;

/** An event on a November day, from one hour to another (local time). */
function event(
  title: string,
  day: number,
  startHour: number,
  endHour: number,
  overrides: Partial<CalendarEvent> = {},
): CalendarEvent {
  return {
    id: `e${nextId++}`,
    userId: 'u1',
    title,
    startAt: new Date(2026, 10, day, startHour).toISOString(),
    endAt: new Date(2026, 10, day, endHour).toISOString(),
    source: 'google',
    ...overrides,
  };
}

/** An all-day event, the way Google stores it: midnight to the next midnight. */
function allDay(title: string, day: number): CalendarEvent {
  return {
    id: `e${nextId++}`,
    userId: 'u1',
    title,
    startAt: new Date(2026, 10, day).toISOString(),
    endAt: new Date(2026, 10, day + 1).toISOString(),
    source: 'google',
  };
}

function assignment(overrides: Partial<Assignment>): Assignment {
  return {
    id: `a${nextId++}`,
    title: 'Problem Set',
    description: null,
    dueAt: new Date(2026, 10, 13, 23, 59),
    completed: false,
    source: 'canvas',
    courseName: 'Electrical Engineering',
    courseCode: 'EE 381',
    courseColor: '#8FA8F0',
    courseTint: '#E3E9FC',
    pointsPossible: null,
    htmlUrl: null,
    estimatedMinutes: 60,
    kind: 'homework',
    ...overrides,
  };
}

/** The summary, with "Also this week" on its own line when there is one. */
function forecastSummary(assignments: Assignment[], events: CalendarEvent[]) {
  const forecast = buildWeeklyForecast(assignments, now, getEventMinutesByDay(events), events);
  return [forecast.summary, forecast.alsoThisWeek].filter(Boolean).join('\n');
}

describe('isOwnPlan', () => {
  it('leaves out Canvas, assignments, study blocks, and classes', () => {
    expect(isOwnPlan(event('Work', 12, 9, 17))).toBe(true);
    expect(isOwnPlan(event('Dinner', 12, 18, 19, { source: 'rise', eventType: 'personal' }))).toBe(true);

    expect(isOwnPlan(event('Quiz', 12, 9, 10, { source: 'canvas' }))).toBe(false);
    expect(isOwnPlan(event('Lab report', 12, 9, 10, { assignmentId: 'a1' }))).toBe(false);
    expect(isOwnPlan(event('Study', 12, 9, 10, { source: 'rise', eventType: 'study' }))).toBe(false);
    expect(isOwnPlan(event('CECS 323', 12, 9, 10, { eventType: 'class' }))).toBe(false);
  });
});

describe('joinNames', () => {
  it('names two, and counts the rest', () => {
    expect(joinNames(['Work'])).toBe('Work');
    expect(joinNames(['Work', 'Dentist'])).toBe('Work and Dentist');
    expect(joinNames(['Work', 'Dentist', 'Gym', 'Dinner'])).toBe('Work, Dentist, and 2 more');
  });
});

describe('getPlansOn', () => {
  it('names a day’s plans in order, once each', () => {
    const events = [
      event('Dentist', 12, 15, 16),
      event('Work', 12, 8, 12),
      event('Work', 12, 13, 14),
      event('Gym', 13, 8, 9),
    ];

    expect(getPlansOn(events, new Date(2026, 10, 12))).toEqual(['Work', 'Dentist']);
  });

  it('shortens long names', () => {
    const [name] = getPlansOn(
      [event('Volunteer shift at the community garden', 12, 9, 12)],
      new Date(2026, 10, 12),
    );

    expect(name).toBe('Volunteer shift at the…');
  });
});

describe('getWeekHighlights', () => {
  it('keeps all-day and long plans, and combines repeats', () => {
    const events = [
      allDay('Mom’s birthday', 11),
      event('Work', 10, 9, 17),
      event('Work', 12, 9, 17),
      event('work', 13, 9, 17),
      // Short, so not a highlight.
      event('Coffee', 12, 10, 11),
      // After the forecast's week.
      allDay('Trip', 20),
    ];

    expect(getWeekHighlights(events, now)).toEqual(['Mom’s birthday', 'Work (3 days)']);
  });

  it('skips a one-time plan already named for the busiest day', () => {
    expect(getWeekHighlights([event('Work', 12, 9, 17)], now, ['Work'])).toEqual([]);
    expect(
      getWeekHighlights([event('Work', 12, 9, 17), event('Work', 13, 9, 17)], now, ['Work']),
    ).toEqual(['Work (2 days)']);
  });
});

describe('the forecast summary with the student’s plans', () => {
  it('says why the busiest day is busy', () => {
    expect(
      forecastSummary(
        [
          assignment({ dueAt: new Date(2026, 10, 10, 23, 59), estimatedMinutes: 90 }),
          assignment({ dueAt: new Date(2026, 10, 12, 23, 59), estimatedMinutes: 30 }),
        ],
        [event('Dentist', 12, 9, 10), event('Shift', 12, 11, 14)],
      ),
    ).toBe(
      'You have 2 assignments due. Thursday is your busiest day: Dentist and Shift.',
    );
  });

  it('names the plans even when nothing is due that day', () => {
    expect(
      forecastSummary(
        [assignment({ dueAt: new Date(2026, 10, 10, 23, 59), estimatedMinutes: 30 })],
        [event('Shift', 12, 9, 17)],
      ),
    ).toBe('You have 1 assignment due. Thursday is your busiest day: Shift.');
  });

  it('keeps the busiest day short when it’s busy with schoolwork only', () => {
    expect(
      forecastSummary(
        [
          assignment({ dueAt: new Date(2026, 10, 10, 23, 59), estimatedMinutes: 30 }),
          assignment({ dueAt: new Date(2026, 10, 12, 23, 59), estimatedMinutes: 120 }),
        ],
        [event('CECS 323', 10, 9, 10, { eventType: 'class' })],
      ),
    ).toBe('You have 2 assignments due. Thursday is your busiest day.');
  });

  it('adds the week’s big plans on a line of their own', () => {
    expect(
      forecastSummary(
        [assignment({ dueAt: new Date(2026, 10, 13, 23, 59) })],
        [allDay('Career fair', 11), event('Work', 10, 9, 17), event('Work', 14, 9, 17)],
      ),
    ).toBe(
      'You have 1 assignment due. Tomorrow is your busiest day: Work.\nAlso this week: Career fair and Work (2 days).',
    );
  });

  it('mentions big plans in a clear week too', () => {
    expect(forecastSummary([], [allDay('Thanksgiving trip', 13)])).toBe(
      'Nothing is due in the next 7 days. Enjoy the breathing room!\nAlso this week: Thanksgiving trip.',
    );
  });
});
