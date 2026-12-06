import { describe, expect, it } from '@jest/globals';

import { parseCanvasMessageResult } from '../canvasMessages';

const id = '6f1c2a3b-4d5e-4f60-8a9b-0c1d2e3f4a5b';

describe('parseCanvasMessageResult', () => {
  it('reads a sent message', () => {
    expect(parseCanvasMessageResult({ id, sent: true, error: 'ignored' })).toEqual({ id, sent: true, error: null });
  });

  it('keeps a short reason when it wasn’t sent', () => {
    expect(parseCanvasMessageResult({ id, sent: false, error: ' No professor found. ' })).toEqual({
      id,
      sent: false,
      error: 'No professor found.',
    });
    expect(parseCanvasMessageResult({ id, sent: false }).error).toBe('Canvas didn’t send the message.');
    expect(parseCanvasMessageResult({ id, sent: false, error: 'x'.repeat(400) }).error).toHaveLength(300);
  });

  it('rejects anything that isn’t a message report', () => {
    expect(() => parseCanvasMessageResult({ id: 'nope', sent: true })).toThrow('message ID');
    expect(() => parseCanvasMessageResult({ id })).toThrow('sent');
    expect(() => parseCanvasMessageResult(null)).toThrow();
  });
});
