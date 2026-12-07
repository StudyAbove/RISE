/**
 * Canvas class names and codes often include the section or term, e.g.
 * "CECS 491B SEC 01", "ENGL 100-02" or "CECS 323, Fall 2026". Students only
 * need the class, so RISE leaves those out everywhere it shows a class,
 * except Settings → Canvas, which shows the full Canvas name.
 */

// "SEC 01", "Sec01", "Sec. 2", "Section 05", "SEC 01/02", "(SEC 03)",
// with any separator in front of it. Needs a number after "Sec", so words
// like "Secure" or "Section Leader Training" are left alone.
const SECTION_PATTERN =
  /\s*[-–,:/]?\s*\(?\bsec(?:tion)?\.?\s*[-#]?\s*\d[0-9a-z]{0,3}(?:\s*[/,&]\s*\d[0-9a-z]{0,3})*\)?/gi;

// The term, e.g. ", Fall 2026", "(Spring 2027)", "Summer '26", "- Winter 2027".
const TERM_PATTERN =
  /\s*[-–,:/]?\s*\(?\b(?:fall|spring|summer|winter|autumn)\s*(?:semester\s*)?['’]?\s*(?:\d{4}|\d{2})\b\)?/gi;

// A section number on the end of a class code, e.g. "ENGL 100-02".
const CODE_SECTION_SUFFIX = /\s*-\s*\d{1,3}$/;

function tidy(text: string) {
  return text
    .replace(/\s{2,}/g, ' ')
    // "BIOL 200 : Cell Biology" → "BIOL 200: Cell Biology"
    .replace(/\s+([:,])/g, '$1')
    .replace(/^[\s\-–,:/]+|[\s\-–,:/]+$/g, '')
    .trim();
}

/**
 * "CECS 491B SEC 01 Senior Project" → "CECS 491B Senior Project", and
 * "CECS 323, Fall 2026" → "CECS 323".
 */
export function removeCourseSection(name: string): string {
  const cleaned = tidy(name.replace(SECTION_PATTERN, ' ').replace(TERM_PATTERN, ' '));

  // Keep the original if cleaning would leave nothing.
  return cleaned || name.trim();
}

/** "CECS 491B-01" or "CECS 491B SEC 01" → "CECS 491B". */
export function removeCourseCodeSection(code: string): string {
  const cleaned = tidy(removeCourseSection(code).replace(CODE_SECTION_SUFFIX, ''));

  return cleaned || code.trim();
}

/**
 * The class's own title for a second line under its code, e.g.
 * "CECS 427 7691 Dynamic Networks" → "Dynamic Networks". Null when the name
 * is just the code again, so nothing repeats.
 */
export function getCourseTitle(name: string, code: string | null): string | null {
  const shortCode = code ? removeCourseCodeSection(code) : null;
  let title = removeCourseSection(name);

  if (shortCode && title.toLowerCase().startsWith(shortCode.toLowerCase())) {
    title = title.slice(shortCode.length);
  }

  // A leftover class number, e.g. "7691", and separators.
  title = tidy(title.replace(/^[\s\-–:,]*\d{3,6}\b/, ''));

  return title && title.toLowerCase() !== shortCode?.toLowerCase() ? title : null;
}
