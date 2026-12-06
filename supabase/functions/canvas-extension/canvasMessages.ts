// "Send in Canvas" for Ask for an extension: the extension picks up messages
// the student approved in the app and reports whether each was sent.
// Kept apart from index.ts so Jest can test it without Deno.

import { InvalidPayloadError } from './canvasSync.ts';

/**
 * A message the extension took but never reported on (e.g. Chrome closed
 * part way) is offered again after this long.
 */
export const RECLAIM_AFTER_MS = 15 * 60 * 1000;

const MAX_ERROR_LENGTH = 300;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CanvasMessageResult = {
  id: string;
  sent: boolean;
  /** Why it wasn't sent, shown to the student. */
  error: string | null;
};

/** The extension's report on one message. */
export function parseCanvasMessageResult(body: unknown): CanvasMessageResult {
  const record = (body ?? {}) as Record<string, unknown>;

  if (typeof record.id !== 'string' || !UUID_PATTERN.test(record.id)) {
    throw new InvalidPayloadError('A valid message ID is required.');
  }

  if (typeof record.sent !== 'boolean') {
    throw new InvalidPayloadError('Say whether the message was sent.');
  }

  const error =
    !record.sent && typeof record.error === 'string' && record.error.trim()
      ? record.error.trim().slice(0, MAX_ERROR_LENGTH)
      : null;

  return {
    id: record.id,
    sent: record.sent,
    error: record.sent ? null : error ?? 'Canvas didn’t send the message.',
  };
}
