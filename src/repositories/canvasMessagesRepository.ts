import { DEV_SKIP_AUTH } from '../lib/devFlags';
import { supabase } from '../lib/supabase';

/** waiting → sending (the extension took it) → sent or failed. */
export type CanvasMessageStatus = 'waiting' | 'sending' | 'sent' | 'failed';

export type CanvasMessage = {
  id: string;
  status: CanvasMessageStatus;
  /** Why it wasn't sent, when it failed. */
  error: string | null;
};

export type NewCanvasMessage = {
  courseId: string;
  assignmentId: string | null;
  subject: string;
  body: string;
};

type CanvasMessageRow = {
  id: string;
  status: CanvasMessageStatus;
  error: string | null;
};

const toCanvasMessage = (row: CanvasMessageRow): CanvasMessage => ({
  id: row.id,
  status: row.status,
  error: row.error,
});

/**
 * Saves an email the student approved with "Send in Canvas". The Rise Chrome
 * extension sends it as a Canvas message to the class's professor, since only
 * the extension is signed in to Canvas. Supabase fills in the student.
 */
export async function queueCanvasMessage(message: NewCanvasMessage): Promise<CanvasMessage> {
  if (DEV_SKIP_AUTH) {
    throw new Error('Sign in to send messages in Canvas.');
  }

  const { data, error } = await supabase
    .from('canvas_message_requests')
    .insert({
      course_id: message.courseId,
      assignment_id: message.assignmentId,
      subject: message.subject.trim(),
      body: message.body.trim(),
    })
    .select('id, status, error')
    .single();

  if (error) {
    throw error;
  }

  return toCanvasMessage(data as CanvasMessageRow);
}

/** Where a queued message is now, e.g. after the extension sent it. */
export async function fetchCanvasMessage(id: string): Promise<CanvasMessage | null> {
  const { data, error } = await supabase
    .from('canvas_message_requests')
    .select('id, status, error')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? toCanvasMessage(data as CanvasMessageRow) : null;
}
