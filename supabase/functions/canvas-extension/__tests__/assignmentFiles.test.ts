import { describe, expect, it } from '@jest/globals';

import { withAttachmentText } from '../../_shared/attachmentText';
import {
  getFileKind,
  normalizeFileIds,
  officeText,
  parseAssignmentFiles,
  mergeRead,
  planRead,
  readAttachmentText,
} from '../assignmentFiles';

const bytes = (...values: number[]) => new Uint8Array(values);
const xml = (text: string) => new TextEncoder().encode(text);

describe('reading assignment files (#200)', () => {
  it('compares the same files in any order, once each', () => {
    expect(normalizeFileIds(['30', 10, '30', '20'])).toEqual(['10', '20', '30']);
    expect(() => normalizeFileIds(['../secret'])).toThrow('Canvas ID');
    // Module pages are read once too, by their slug.
    expect(normalizeFileIds(['page:project3', '12'])).toEqual(['12', 'page:project3']);
    expect(() => normalizeFileIds(['page:../../admin'])).toThrow();
  });

  it('reads the extension’s list of assignments and their files', () => {
    expect(
      parseAssignmentFiles({ assignments: [{ canvasAssignmentId: 7, fileIds: ['5'] }] }),
    ).toEqual([{ canvasAssignmentId: '7', fileIds: ['5'] }]);
    expect(() => parseAssignmentFiles({ assignments: 'all' })).toThrow();
  });

  it('only accepts files whose contents match their name', () => {
    expect(getFileKind('Lab 3.pdf', bytes(0x25, 0x50, 0x44, 0x46))).toBe('pdf');
    expect(getFileKind('prompt.PNG', bytes(0x89, 0x50, 0x4e, 0x47))).toBe('image');
    expect(getFileKind('slides.pptx', bytes(0x50, 0x4b))).toBe('pptx');
    expect(getFileKind('virus.pdf', bytes(0x4d, 0x5a))).toBeNull();
    expect(getFileKind('notes.zip', bytes(0x50, 0x4b))).toBeNull();
  });

  it('pulls the text out of a Word document, one paragraph per line', () => {
    const document = xml(
      '<w:document><w:body>' +
        '<w:p><w:r><w:t>Answer problems </w:t></w:r><w:r><w:t xml:space="preserve">1&amp;2</w:t></w:r></w:p>' +
        '<w:p><w:r><w:t>Two pages max.</w:t></w:r></w:p>' +
      '</w:body></w:document>',
    );

    expect(officeText('docx', { 'word/document.xml': document })).toBe(
      'Answer problems 1&2\nTwo pages max.',
    );
  });

  it('pulls the text out of slides in order', () => {
    const slide = (text: string) => xml(`<p:sld><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sld>`);

    expect(
      officeText('pptx', {
        'ppt/slides/slide10.xml': slide('Last'),
        'ppt/slides/slide2.xml': slide('Second'),
        'ppt/slides/slide1.xml': slide('First'),
        'ppt/notesSlides/notesSlide1.xml': slide('Speaker notes'),
      }),
    ).toBe('Slide 1:\nFirst\n\nSlide 2:\nSecond\n\nSlide 3:\nLast');
  });

  it('keeps the answer within the saved limit and treats blank as nothing', () => {
    expect(readAttachmentText('  \n ')).toBeNull();
    expect(readAttachmentText('x'.repeat(7000))).toHaveLength(6000);
  });

  it('adds the files’ instructions after the description', () => {
    expect(withAttachmentText(null, 'Write 2 pages.')).toBe(
      'From the attached files:\nWrite 2 pages.',
    );
    expect(withAttachmentText('See attached.', 'Write 2 pages.')).toBe(
      'See attached.\n\nFrom the attached files:\nWrite 2 pages.',
    );
    expect(withAttachmentText('Read ch. 4', null)).toBe('Read ch. 4');
    expect(withAttachmentText('  ', null)).toBeNull();
  });

  it('reads only what is still missing, and starts over when a file changes', () => {
    expect(planRead([], ['1', '2'])).toEqual({ reset: false, missing: ['1', '2'] });
    // "2" was left out last time (e.g. over the upload limit), so it's still missing.
    expect(planRead(['1'], ['1', '2'])).toEqual({ reset: false, missing: ['2'] });
    expect(planRead(['1', '2'], ['1', '2'])).toEqual({ reset: false, missing: [] });
    // "1" was replaced with "3", so everything is read again.
    expect(planRead(['1', '2'], ['2', '3'])).toEqual({ reset: true, missing: ['2', '3'] });
  });

  it('adds newly read text to what was already saved', () => {
    const linked = ['1', '2'];

    expect(
      mergeRead({ ids: ['1'], text: 'Part A.' }, planRead(['1'], linked), linked, { ids: ['2'], texts: ['Part B.'] }),
    ).toEqual({ ids: ['1', '2'], text: 'Part A.\n\nPart B.' });

    expect(
      mergeRead({ ids: ['9'], text: 'Old.' }, planRead(['9'], linked), linked, { ids: ['1'], texts: ['New.'] }),
    ).toEqual({ ids: ['1'], text: 'New.' });
  });
});
