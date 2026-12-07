import { getCourseTitle, removeCourseCodeSection, removeCourseSection } from '../utils/courseNames';

describe('removeCourseSection', () => {
  it.each([
    ['CECS 491B SEC 01 Senior Project I', 'CECS 491B Senior Project I'],
    ['CECS 491B - SEC 01', 'CECS 491B'],
    ['BIOL 200 Sec01: Cell Biology', 'BIOL 200: Cell Biology'],
    ['EE 381 Section 05', 'EE 381'],
    ['MATH 122 Sec. 2', 'MATH 122'],
    ['ENGL 100 (SEC 03)', 'ENGL 100'],
    ['CECS 274 SEC 01/02 Data Structures', 'CECS 274 Data Structures'],
  ])('turns "%s" into "%s"', (name, cleaned) => {
    expect(removeCourseSection(name)).toBe(cleaned);
  });

  it.each(['Secure Software Design', 'Section Leader Training', 'Cell Biology'])(
    'leaves "%s" alone',
    (name) => {
      expect(removeCourseSection(name)).toBe(name);
    },
  );
});

describe('removeCourseCodeSection', () => {
  it.each([
    ['CECS 491B SEC 01', 'CECS 491B'],
    ['CECS 491B-SEC01', 'CECS 491B'],
    ['ENGL 100-02', 'ENGL 100'],
    ['EE 381', 'EE 381'],
  ])('turns "%s" into "%s"', (code, cleaned) => {
    expect(removeCourseCodeSection(code)).toBe(cleaned);
  });

  it('leaves out the term too', () => {
    expect(removeCourseCodeSection('CECS 323, Fall 2026')).toBe('CECS 323');
    expect(removeCourseSection('Fall 2026 CECS 491B Sec03')).toBe('CECS 491B');
    expect(removeCourseSection('Senior Project (Spring 2027)')).toBe('Senior Project');
    expect(removeCourseSection("HIST 101 - Summer '26")).toBe('HIST 101');
    // Words that only look like a term stay.
    expect(removeCourseSection('Falls Creek 2026 Lab')).toBe('Falls Creek 2026 Lab');
  });
});

describe('getCourseTitle', () => {
  it('keeps just the class title for the second line', () => {
    expect(getCourseTitle('CECS 427 7691 Dynamic Networks', 'CECS 427')).toBe('Dynamic Networks');
    expect(getCourseTitle('CECS 491B 7273 Computer Sci Senior Project', 'CECS 491B Sec03')).toBe(
      'Computer Sci Senior Project',
    );
    expect(getCourseTitle('BIOL 201: Cell Biology', 'BIOL 201')).toBe('Cell Biology');
    expect(getCourseTitle('Database Fundamentals', 'CECS 323')).toBe('Database Fundamentals');
  });

  it('leaves it out when the name is just the code', () => {
    expect(getCourseTitle('CECS 323, Fall 2026', 'CECS 323, Fall 2026')).toBeNull();
    expect(getCourseTitle('CECS 323', null)).toBe('CECS 323');
  });
});
