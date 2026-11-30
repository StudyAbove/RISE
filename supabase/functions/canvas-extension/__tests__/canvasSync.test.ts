import {
  buildCanvasNameProfileUpdate,
  COURSE_COLOR_KEYS,
  findRemovedAssignmentIds,
  InvalidPayloadError,
  isPairingCode,
  parseCourseChoices,
  parseSyncPayload,
  pickColorsForNewCourses,
  parseSyllabusReview,
  readClassDates,
  readClassMeetings,
} from '../canvasSync';
import { COURSE_COLOR_KEYS as APP_COURSE_COLOR_KEYS } from '../../../../src/theme/courseColors';

function validPayload() {
  return {
    canvasDomain: 'csulb.instructure.com',
    courses: [{ id: 101, name: 'BIOL 201: Cell Biology', code: 'BIOL 201', term: 'Fall 2026' }],
    assignments: [
      {
        id: 9001,
        courseId: 101,
        title: '  Osmosis Lab Report  ',
        description: 'Write up the lab.',
        dueAt: '2026-11-13T23:59:00Z',
        pointsPossible: 50,
        htmlUrl: 'https://csulb.instructure.com/courses/101/assignments/9001',
        submitted: true,
      },
    ],
  };
}

describe('parseSyncPayload', () => {
  it('shapes courses and assignments for saving', () => {
    expect(parseSyncPayload(validPayload())).toEqual({
      canvasDomain: 'csulb.instructure.com',
      studentName: null,
      courses: [
        {
          canvasCourseId: '101',
          name: 'BIOL 201: Cell Biology',
          code: 'BIOL 201',
          term: 'Fall 2026',
          syllabusText: null,
        },
      ],
      assignments: [
        {
          canvasAssignmentId: '9001',
          canvasCourseId: '101',
          title: 'Osmosis Lab Report',
          description: 'Write up the lab.',
          dueAt: '2026-11-13T23:59:00.000Z',
          pointsPossible: 50,
          htmlUrl: 'https://csulb.instructure.com/courses/101/assignments/9001',
          submitted: true,
        },
      ],
    });
  });

  it("reads the student's Canvas name for the greeting", () => {
    expect(parseSyncPayload({ ...validPayload(), studentName: '  Julia Matinyan  ' }).studentName).toBe(
      'Julia Matinyan',
    );
    expect(parseSyncPayload({ ...validPayload(), studentName: 'x'.repeat(500) }).studentName).toHaveLength(100);
    expect(parseSyncPayload({ ...validPayload(), studentName: 42 }).studentName).toBeNull();
    expect(parseSyncPayload({ ...validPayload(), studentName: '   ' }).studentName).toBeNull();
  });

  it('fills in safe defaults for missing details', () => {
    const payload = validPayload();
    payload.assignments[0] = {
      id: 9001,
      courseId: 101,
      title: '',
      description: '',
      dueAt: 'not a date',
      pointsPossible: Number.NaN,
      htmlUrl: 'javascript:alert(1)',
      submitted: false,
    };

    expect(parseSyncPayload(payload).assignments[0]).toMatchObject({
      title: 'Untitled assignment',
      description: null,
      dueAt: null,
      pointsPossible: null,
      htmlUrl: null,
      submitted: false,
    });
  });

  it.each([
    ['no assignments list', { canvasDomain: 'csulb.instructure.com', courses: [] }],
    ['a bad Canvas ID', { ...validPayload(), courses: [{ id: 'abc', name: 'X' }] }],
    ['a bad domain', { ...validPayload(), canvasDomain: 'not a domain' }],
    [
      'an assignment for a course that was not synced',
      { ...validPayload(), assignments: [{ ...validPayload().assignments[0], courseId: 999 }] },
    ],
  ])('rejects %s', (_, body) => {
    expect(() => parseSyncPayload(body)).toThrow(InvalidPayloadError);
  });
});

describe(
  'buildCanvasNameProfileUpdate',
  () => {
    const updatedAt =
      '2026-11-18T20:00:00.000Z';

    it(
      'updates the Canvas name and effective display name when Canvas is selected',
      () => {
        expect(
          buildCanvasNameProfileUpdate(
            'Julia Matinyan',
            'canvas',
            updatedAt,
          ),
        ).toEqual({
          canvas_display_name:
            'Julia Matinyan',
          display_name:
            'Julia Matinyan',
          updated_at: updatedAt,
        });
      },
    );

    it(
      'updates only the saved Canvas name when Custom is selected',
      () => {
        expect(
          buildCanvasNameProfileUpdate(
            'Julia Matinyan',
            'custom',
            updatedAt,
          ),
        ).toEqual({
          canvas_display_name:
            'Julia Matinyan',
          updated_at: updatedAt,
        });
      },
    );

    it(
      'keeps legacy profiles on the existing Canvas-name behavior',
      () => {
        expect(
          buildCanvasNameProfileUpdate(
            'Julia Matinyan',
            null,
            updatedAt,
          ),
        ).toEqual({
          canvas_display_name:
            'Julia Matinyan',
          display_name:
            'Julia Matinyan',
          updated_at: updatedAt,
        });
      },
    );
  },
);

describe('findRemovedAssignmentIds', () => {
  it('returns saved assignments that Canvas no longer lists', () => {
    const saved = [
      { id: 'kept', canvas_assignment_id: '1' },
      { id: 'removed', canvas_assignment_id: '2' },
    ];

    expect(findRemovedAssignmentIds(saved, new Set(['1']))).toEqual(['removed']);
  });
});

describe('isPairingCode', () => {
  it.each([
    ['123456', true],
    ['012345', true],
    ['12345', false],
    ['12a456', false],
    [123456, false],
  ])('%p → %p', (value, expected) => {
    expect(isPairingCode(value)).toBe(expected);
  });
});

describe('parseCourseChoices', () => {
  it('reads which classes to sync and their colors', () => {
    expect(
      parseCourseChoices({ choices: [{ canvasCourseId: 101, color: 'coral', syncEnabled: false }] }),
    ).toEqual([{ canvasCourseId: '101', color: 'coral', syncEnabled: false }]);
  });

  it('rejects colors that are not in the palette', () => {
    expect(() =>
      parseCourseChoices({ choices: [{ canvasCourseId: 101, color: 'red', syncEnabled: true }] }),
    ).toThrow(InvalidPayloadError);
  });
});

describe('pickColorsForNewCourses', () => {
  it('uses colors the student has not used yet, in palette order', () => {
    expect(pickColorsForNewCourses(['sunbeam', 'coral'], 3)).toEqual(['apricot', 'blush', 'lilac']);
  });

  it('starts repeating once every color is taken', () => {
    expect(pickColorsForNewCourses([...COURSE_COLOR_KEYS], 2)).toEqual(['sunbeam', 'apricot']);
  });

  it('offers the same colors as the app', () => {
    expect([...COURSE_COLOR_KEYS]).toEqual(APP_COURSE_COLOR_KEYS);
  });
});

describe('readClassMeetings', () => {
  const monday = { day_of_week: 1, start_time: '10:00', end_time: '10:50', location: null };

  it('keeps each day the class meets', () => {
    expect(
      readClassMeetings([
        monday,
        { day_of_week: 3, start_time: '10:00', end_time: '10:50' },
        { day_of_week: 4, start_time: '14:00:00', end_time: '16:45:00', location: '  Lab: Science 210 ' },
      ]),
    ).toEqual([
      monday,
      { day_of_week: 3, start_time: '10:00', end_time: '10:50', location: null },
      { day_of_week: 4, start_time: '14:00:00', end_time: '16:45:00', location: 'Lab: Science 210' },
    ]);
  });

  it('returns undefined when no class times were sent, so saved ones are kept', () => {
    expect(readClassMeetings(undefined)).toBeUndefined();
    expect(readClassMeetings([])).toEqual([]);
  });

  it('rejects incomplete or impossible class times', () => {
    expect(() => readClassMeetings([{ ...monday, day_of_week: null }])).toThrow(InvalidPayloadError);
    expect(() => readClassMeetings([{ ...monday, day_of_week: 7 }])).toThrow(InvalidPayloadError);
    expect(() => readClassMeetings([{ ...monday, start_time: null }])).toThrow(InvalidPayloadError);
    expect(() => readClassMeetings([{ ...monday, end_time: '25:00' }])).toThrow(InvalidPayloadError);
    expect(() => readClassMeetings([{ ...monday, end_time: '09:00' }])).toThrow('must end after it starts');
    expect(() => readClassMeetings([{ ...monday, end_time: '10:00' }])).toThrow('must end after it starts');
    expect(() => readClassMeetings('MWF')).toThrow(InvalidPayloadError);
    expect(() => readClassMeetings(Array(31).fill(monday))).toThrow(InvalidPayloadError);
  });
});

describe('parseSyllabusReview class times', () => {
  const review = {
    confirmed: true,
    course_id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    grading_method: 'points',
    office_hours: [],
    topics: [],
  };

  it('includes class times when the extension sends them', () => {
    const parsed = parseSyllabusReview({
      review: {
        ...review,
        class_meetings: [{ day_of_week: 2, start_time: '13:30', end_time: '14:45', location: null }],
      },
    });

    expect(parsed.class_meetings).toEqual([
      { day_of_week: 2, start_time: '13:30', end_time: '14:45', location: null },
    ]);
  });

  it('leaves class times out for an older extension that does not send them', () => {
    expect(parseSyllabusReview({ review })).not.toHaveProperty('class_meetings');
  });
});

describe('readClassDates', () => {
  it('reads the first and last day of class', () => {
    expect(readClassDates({ first_class_date: '2026-08-24', last_class_date: '2026-12-11' })).toEqual({
      first_class_date: '2026-08-24',
      last_class_date: '2026-12-11',
    });
  });

  it('allows either date to be unknown', () => {
    expect(readClassDates({ first_class_date: '2026-08-24', last_class_date: null })).toEqual({
      first_class_date: '2026-08-24',
      last_class_date: null,
    });
    expect(readClassDates({ last_class_date: '' })).toEqual({ first_class_date: null, last_class_date: null });
  });

  it('is undefined when neither date is sent, so saved dates are kept', () => {
    expect(readClassDates({ class_location: 'Room 101' })).toBeUndefined();
  });

  it('rejects dates that are malformed, impossible, or out of order', () => {
    expect(() => readClassDates({ first_class_date: '08/24/2026' })).toThrow(InvalidPayloadError);
    expect(() => readClassDates({ first_class_date: '2026-02-30' })).toThrow('must be a date');
    expect(() => readClassDates({ last_class_date: 20261211 })).toThrow(InvalidPayloadError);
    expect(() =>
      readClassDates({ first_class_date: '2026-12-11', last_class_date: '2026-08-24' }),
    ).toThrow('on or after the first day');
  });
});

describe('parseSyllabusReview class dates', () => {
  const review = {
    confirmed: true,
    course_id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    grading_method: 'points',
    office_hours: [],
    topics: [],
  };

  it('includes the class dates when the extension sends them', () => {
    expect(
      parseSyllabusReview({ review: { ...review, first_class_date: '2026-08-24', last_class_date: '2026-12-11' } }),
    ).toMatchObject({ first_class_date: '2026-08-24', last_class_date: '2026-12-11' });
  });

  it('leaves them out for an older extension that does not send them', () => {
    const parsed = parseSyllabusReview({ review });

    expect(parsed).not.toHaveProperty('first_class_date');
    expect(parsed).not.toHaveProperty('last_class_date');
  });
});
