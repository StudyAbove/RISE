// Backend for the RISE Canvas browser extension (#22).
//
// POST { action: 'pair', email, code }             → { token }
// POST { action: 'courses', canvasDomain, courses } → { courses } with colors and sync choices
// POST { action: 'saveCourseChoices', choices }     → { saved }
// POST { action: 'sync', ...canvas data }           → { courses, assignments, removed, syncedAt }
// multipart + x-rise-extension-action: extractSyllabusDocument → { syllabusInfo }
// POST { action: 'assignmentsNeedingFiles', assignments } → { assignments } still to read (#200)
// multipart + x-rise-extension-action: readAssignmentFiles → { read } (#200)
// POST { action: 'claimCanvasMessages' }            → { messages } approved in the app, to send in Canvas
// POST { action: 'canvasMessageResult', id, sent, error? } → { saved }
// Prototype actions require the paired extension token and save isolated test runs.
//   (canvas data includes studentName, saved for the greeting if unset)
// POST { action: 'aiStatus' }                       → { aiDisabled }
// POST { action: 'disconnect' }                     → { disconnected: true }
//
// After pairing, the extension sends its token in the x-rise-extension-token
// header. JWT verification is off for this function (see config.toml) because
// the extension has no Supabase session of its own.

import Anthropic from 'npm:@anthropic-ai/sdk@0.134.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@0.134.0/helpers/zod';
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { unzipSync } from 'npm:fflate@0.8.2';
import { z } from 'npm:zod@4.6.7';

import { parseCanvasMessageResult, RECLAIM_AFTER_MS } from './canvasMessages.ts';
import {
  ATTACHMENT_SYSTEM_PROMPT,
  getFileKind,
  getImageType,
  MAX_ASSIGNMENT_FILES,
  MAX_FILE_BYTES,
  MAX_UPLOAD_BYTES,
  normalizeFileIds,
  officeText,
  parseAssignmentFiles,
  readAttachmentText,
  READ_FILES_AFTER_DUE_MS,
  mergeRead,
  planRead,
} from './assignmentFiles.ts';

import {
  buildCanvasNameProfileUpdate,
  findRemovedAssignmentIds,
  InvalidPayloadError,
  isPairingCode,
  parseCourseChoices,
  parseSyllabusReview,
  parseSyncPayload,
  pickColorsForNewCourses,
  type SavedSyllabusReview,
  type SyncedCourse,
} from './canvasSync.ts';
import {
  extractSyllabusDocument as extractSyllabusFile,
  extractSyllabusInfo,
  extractSyllabusSources as extractSyllabusBundle,
} from './syllabusAi.ts';
import { AI_DISABLED_CODE, AI_DISABLED_MESSAGE, isAiDisabled } from '../_shared/aiPreference.ts';

// A code stops working after this many wrong guesses.
const MAX_PAIRING_ATTEMPTS = 5;

// Rows per upsert request.
const UPSERT_BATCH_SIZE = 500;

const PAIRING_FAILED_MESSAGE =
  "That email and code don't match. Check the code in the Rise app and try again.";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-rise-extension-token, x-rise-extension-action',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** A random URL-safe token for the extension to keep. */
function createToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function createAdminClient() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase environment variables are missing.');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function isLocalSupabaseRuntime() {
  try {
    const hostname = new URL(Deno.env.get('SUPABASE_URL') || '').hostname;
    return ['kong', 'localhost', '127.0.0.1'].includes(hostname);
  } catch {
    return false;
  }
}

function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
}

/**
 * Checks the email and code the student typed into the extension. The email
 * is only compared with the account that made the code; it isn't stored again.
 */
async function pairExtension(supabase: SupabaseClient, body: Record<string, unknown>) {
  const { email, code } = body;

  if (typeof email !== 'string' || !email.includes('@') || !isPairingCode(code)) {
    return jsonResponse({ error: 'Enter your email and the 6-digit code from the Rise app.' }, 400);
  }

  const { data: userId, error: lookupError } = await supabase.rpc('find_user_id_by_email', {
    lookup_email: email,
  });

  if (lookupError) {
    throw lookupError;
  }

  if (!userId) {
    return jsonResponse({ error: PAIRING_FAILED_MESSAGE }, 401);
  }

  const { data: pairingCode, error: codeError } = await supabase
    .from('extension_pairing_codes')
    .select('id, code_hash, failed_attempts')
    .eq('user_id', userId)
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (codeError) {
    throw codeError;
  }

  if (!pairingCode) {
    return jsonResponse({ error: PAIRING_FAILED_MESSAGE }, 401);
  }

  if ((await sha256Hex(`${userId}:${code}`)) !== pairingCode.code_hash) {
    const failedAttempts = pairingCode.failed_attempts + 1;

    await supabase
      .from('extension_pairing_codes')
      .update({
        failed_attempts: failedAttempts,
        // Too many wrong guesses: expire the code so it can't be brute-forced.
        ...(failedAttempts >= MAX_PAIRING_ATTEMPTS ? { expires_at: new Date().toISOString() } : {}),
      })
      .eq('id', pairingCode.id);

    return jsonResponse({ error: PAIRING_FAILED_MESSAGE }, 401);
  }

  const token = createToken();

  const { error: useCodeError } = await supabase
    .from('extension_pairing_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', pairingCode.id);

  if (useCodeError) {
    throw useCodeError;
  }

  const { error: tokenError } = await supabase
    .from('extension_tokens')
    .insert({ user_id: userId, token_hash: await sha256Hex(token) });

  if (tokenError) {
    throw tokenError;
  }

  // Keeps an existing row (and its on/off setting) if the student reconnects.
  const { error: connectionError } = await supabase
    .from('canvas_connections')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true });

  if (connectionError) {
    throw connectionError;
  }

  return jsonResponse({ token });
}

/** The student the extension token belongs to, or null if it isn't valid. */
async function findTokenUser(supabase: SupabaseClient, token: string | null) {
  if (!token) {
    return null;
  }

  const { data, error } = await supabase
    .from('extension_tokens')
    .select('id, user_id')
    .eq('token_hash', await sha256Hex(token))
    .is('revoked_at', null)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  await supabase
    .from('extension_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', data.id);

  return { tokenId: data.id as string, userId: data.user_id as string };
}

type SavedCourse = {
  id: string;
  canvas_course_id: string;
  name: string;
  code: string | null;
  term: string | null;
  color: string | null;
  sync_enabled: boolean;
};

/** Returns a 403 response when the student turned Canvas sync off in the app. */
async function checkSyncEnabled(supabase: SupabaseClient, userId: string) {
  const { data: connection, error } = await supabase
    .from('canvas_connections')
    .select('enabled')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (connection && !connection.enabled) {
    return jsonResponse(
      { error: 'Canvas sync is turned off in the Rise app.', code: 'sync_disabled' },
      403,
    );
  }

  return null;
}

/**
 * Returns a 403 response when the student turned AI features off in the app.
 * The extension then falls back to entering syllabus details by hand.
 */
async function checkAiEnabled(supabase: SupabaseClient, userId: string) {
  if (await isAiDisabled(supabase, userId)) {
    return jsonResponse({ error: AI_DISABLED_MESSAGE, code: AI_DISABLED_CODE }, 403);
  }

  return null;
}

/**
 * Saves the student's Canvas classes, keeping the colors and sync choices
 * they already made, and gives new classes a color of their own.
 */
async function saveCourses(supabase: SupabaseClient, userId: string, courses: SyncedCourse[]) {
  const { data, error } = await supabase
    .from('courses')
    .upsert(
      courses.map((course) => ({
        user_id: userId,
        canvas_course_id: course.canvasCourseId,
        name: course.name,
        code: course.code,
        term: course.term,
      })),
      { onConflict: 'user_id,canvas_course_id' },
    )
    .select('id, canvas_course_id, name, code, term, color, sync_enabled');

  if (error) {
    throw error;
  }

  const savedCourses = (data ?? []) as SavedCourse[];
  const uncolored = savedCourses.filter((course) => !course.color);

  if (uncolored.length > 0) {
    const { data: colored, error: colorsError } = await supabase
      .from('courses')
      .select('color')
      .eq('user_id', userId)
      .not('color', 'is', null);

    if (colorsError) {
      throw colorsError;
    }

    const newColors = pickColorsForNewCourses(
      (colored ?? []).map((course) => course.color),
      uncolored.length,
    );

    for (const [index, course] of uncolored.entries()) {
      const { error: updateError } = await supabase
        .from('courses')
        .update({ color: newColors[index] })
        .eq('id', course.id);

      if (updateError) {
        throw updateError;
      }

      course.color = newColors[index];
    }
  }

  return savedCourses;
}

/** The class list for the extension's "Choose your classes" screen. */
async function listCourses(supabase: SupabaseClient, userId: string, body: unknown) {
  const disabledResponse = await checkSyncEnabled(supabase, userId);

  if (disabledResponse) {
    return disabledResponse;
  }

  const payload = parseSyncPayload({ ...(body as Record<string, unknown>), assignments: [] });
  const savedCourses = await saveCourses(supabase, userId, payload.courses);

  return jsonResponse({
    courses: savedCourses.map((course) => ({
      courseId: course.id,
      canvasCourseId: course.canvas_course_id,
      name: course.name,
      code: course.code,
      term: course.term,
      color: course.color,
      syncEnabled: course.sync_enabled,
    })),
  });
}

/** Selected classes without a normalized syllabus record. */
async function listMissingSyllabusCourses(supabase: SupabaseClient, userId: string) {
  const { data: courses, error: courseError } = await supabase
    .from('courses')
    .select('id, canvas_course_id, name, code, term')
    .eq('user_id', userId)
    .eq('sync_enabled', true)
    .order('name');

  if (courseError) throw courseError;
  if (!courses?.length) return jsonResponse({ courses: [] });

  const { data: syllabi, error: syllabusError } = await supabase
    .from('syllabi')
    .select('course_id')
    .in('course_id', courses.map((course) => course.id));

  if (syllabusError) throw syllabusError;

  const coursesWithSyllabi = new Set((syllabi ?? []).map((syllabus) => syllabus.course_id));
  return jsonResponse({
    courses: courses
      .filter((course) => !coursesWithSyllabi.has(course.id))
      .map((course) => ({
        courseId: course.id,
        canvasCourseId: course.canvas_course_id,
        name: course.name,
        code: course.code,
        term: course.term,
      })),
  });
}

async function saveCourseChoices(supabase: SupabaseClient, userId: string, body: unknown) {
  const choices = parseCourseChoices(body);

  for (const choice of choices) {
    const { error } = await supabase
      .from('courses')
      .update({ color: choice.color, sync_enabled: choice.syncEnabled })
      .eq('user_id', userId)
      .eq('canvas_course_id', choice.canvasCourseId);

    if (error) {
      throw error;
    }
  }

  return jsonResponse({ saved: choices.length });
}

/**
 * Saves the latest Canvas name for account settings (#35).
 *
 * Home still reads profiles.display_name. When Canvas is the selected
 * display-name source, the latest Canvas name also becomes display_name.
 * A custom selection is never overwritten by Canvas sync.
 *
 * A failure here shouldn't fail the sync.
 */
async function saveStudentName(
  supabase: SupabaseClient,
  userId: string,
  name: string | null,
) {
  if (!name) return;

  const { data: profile, error: profileError } =
    await supabase
      .from('profiles')
      .select('display_name_source')
      .eq('id', userId)
      .maybeSingle();

  if (profileError) {
    console.error(
      'Could not read the display name source:',
      profileError,
    );
    return;
  }

  const updates =
    buildCanvasNameProfileUpdate(
      name,
      profile?.display_name_source,
      new Date().toISOString(),
    );

  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId);

  if (error) {
    console.error(
      'Could not save the Canvas name:',
      error,
    );
  }
}

async function syncCanvas(supabase: SupabaseClient, userId: string, body: unknown) {
  const disabledResponse = await checkSyncEnabled(supabase, userId);

  if (disabledResponse) {
    return disabledResponse;
  }

  const payload = parseSyncPayload(body);
  const syncedAt = new Date().toISOString();

  try {
    const savedCourses = await saveCourses(supabase, userId, payload.courses);

    const courseIdByCanvasId = new Map(savedCourses.map((course) => [course.canvas_course_id, course.id]));
    const enabledCanvasIds = new Set(
      savedCourses.filter((course) => course.sync_enabled).map((course) => course.canvas_course_id),
    );

    const syllabusReviews = await getSyllabusReviews(
      supabase,
      userId,
      savedCourses.filter((course) => course.sync_enabled),
      payload.courses,
    );

    // Only the classes the student chose to sync.
    const assignments = payload.assignments.filter((assignment) =>
      enabledCanvasIds.has(assignment.canvasCourseId),
    );

    const assignmentRows = assignments.map((assignment) => ({
      user_id: userId,
      course_id: courseIdByCanvasId.get(assignment.canvasCourseId) ?? null,
      canvas_assignment_id: assignment.canvasAssignmentId,
      title: assignment.title,
      description: assignment.description,
      due_at: assignment.dueAt,
      points_possible: assignment.pointsPossible,
      html_url: assignment.htmlUrl,
      source: 'canvas',
      submission_types: assignment.submissionTypes,
      removed_at: null,
      updated_at: syncedAt,
      // Only mark work done when Canvas says it was submitted, so a sync never
      // un-checks something the student finished in RISE. Canvas's submission
      // time is kept as the completion date (#175); without one, the database
      // uses the time of the sync.
      ...(assignment.submitted
        ? { completed: true, completed_at: assignment.submittedAt }
        : {}),
    }));

    // Rows in one upsert need the same columns, so submitted and unsubmitted
    // assignments go in separate batches.
    const submittedRows = assignmentRows.filter((row) => 'completed' in row);
    const otherRows = assignmentRows.filter((row) => !('completed' in row));

    for (const batch of [...chunk(submittedRows, UPSERT_BATCH_SIZE), ...chunk(otherRows, UPSERT_BATCH_SIZE)]) {
      const { error } = await supabase
        .from('assignments')
        .upsert(batch, { onConflict: 'user_id,canvas_assignment_id' });

      if (error) {
        throw error;
      }
    }

    // Hide assignments that left Canvas, and ones from classes the student
    // stopped syncing. They come back if the class is turned on again.
    const syncedCourseIds = savedCourses.map((course) => course.id);
    let removedIds: string[] = [];

    if (syncedCourseIds.length > 0) {
      const { data: savedAssignments, error: savedError } = await supabase
        .from('assignments')
        .select('id, canvas_assignment_id')
        .eq('user_id', userId)
        .eq('source', 'canvas')
        .is('removed_at', null)
        .in('course_id', syncedCourseIds);

      if (savedError) {
        throw savedError;
      }

      removedIds = findRemovedAssignmentIds(
        savedAssignments ?? [],
        new Set(assignments.map((assignment) => assignment.canvasAssignmentId)),
      );

      for (const batch of chunk(removedIds, UPSERT_BATCH_SIZE)) {
        const { error } = await supabase
          .from('assignments')
          .update({ removed_at: syncedAt })
          .in('id', batch);

        if (error) {
          throw error;
        }
      }
    }

    await saveStudentName(supabase, userId, payload.studentName);

    await supabase.from('canvas_connections').upsert({
      user_id: userId,
      canvas_domain: payload.canvasDomain,
      last_synced_at: syncedAt,
      last_sync_status: 'success',
      last_sync_error: null,
      updated_at: syncedAt,
    });

    return jsonResponse({
      courses: enabledCanvasIds.size,
      assignments: assignments.length,
      removed: removedIds.length,
      syncedAt,
      syllabusReviews,
    });
  } catch (error) {
    await supabase.from('canvas_connections').upsert({
      user_id: userId,
      last_sync_status: 'error',
      last_sync_error: error instanceof Error ? error.message : 'Sync failed',
      updated_at: new Date().toISOString(),
    });

    throw error;
  }
}

type ReviewCourse = Pick<SavedCourse, 'id' | 'canvas_course_id' | 'name'>;

async function mapWithLimit<T, R>(items: T[], limit: number, mapItem: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex++;
        results[index] = await mapItem(items[index]);
      }
    }),
  );

  return results;
}

/** Returns AI suggestions only for courses the student has not confirmed yet. */
async function getSyllabusReviews(
  supabase: SupabaseClient,
  userId: string,
  courses: ReviewCourse[],
  incomingCourses: SyncedCourse[],
) {
  if (courses.length === 0) {
    return [];
  }

  const aiDisabled = await isAiDisabled(supabase, userId);

  const { data: reviewState, error } = await supabase
    .from('courses')
    .select('id, canvas_course_id, syllabus_info_confirmed_at')
    .eq('user_id', userId)
    .in('id', courses.map((course) => course.id));

  if (error) {
    throw error;
  }

  const incomingByCanvasId = new Map(incomingCourses.map((course) => [course.canvasCourseId, course]));
  const confirmedIds = new Set(
    (reviewState ?? [])
      .filter((course) => course.syllabus_info_confirmed_at)
      .map((course) => course.canvas_course_id),
  );

  return await mapWithLimit(
    courses.filter((course) => !confirmedIds.has(course.canvas_course_id)),
    4,
    async (course) => {
        const incoming = incomingByCanvasId.get(course.canvas_course_id);
        const syllabusText = incoming?.syllabusText;
        let syllabusInfo = null;
        let processingError: string | null = null;

        if (syllabusText && aiDisabled) {
          processingError = 'AI syllabus pulling is turned off in RISE Settings. Add the details below.';
        } else if (syllabusText) {
          try {
            syllabusInfo = await extractSyllabusInfo(syllabusText, course.name);
          } catch {
            processingError = 'RISE could not process this syllabus. Add or correct the details below.';
          }
        }

        return {
          courseId: course.id,
          courseName: course.name,
          hasSyllabus: Boolean(syllabusText),
          syllabusInfo,
          ...(processingError ? { processingError } : {}),
        };
    },
  );
}

/** Writes only a student-confirmed review to that student's own course. */
async function saveSyllabusReview(
  supabase: SupabaseClient,
  userId: string,
  body: unknown,
) {
  const review: SavedSyllabusReview = parseSyllabusReview(body);
  const { error } = await supabase.rpc('save_course_syllabus_review', {
    p_user_id: userId,
    p_course_id: review.courseId,
    p_review: {
      professor_name: review.professor_name,
      professor_email: review.professor_email,
      class_location: review.class_location,
      grading_method: review.grading_method,
      late_work: review.late_work,
      office_hours: review.office_hours,
      topics: review.topics,
    },
  });

  if (error) {
    throw error;
  }

  return jsonResponse({ saved: true });
}

/** Parses an uploaded Canvas syllabus document without storing the file. */
async function extractSyllabusDocument(
  supabase: SupabaseClient,
  userId: string,
  form: FormData,
) {
  const courseId = form.get('courseId');
  const sourceContext = typeof form.get('sourceContext') === 'string'
    ? String(form.get('sourceContext')).slice(0, 9_000)
    : '';
  const uploadedFile = form.get('file');
  if (typeof courseId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courseId)) {
    return jsonResponse({ error: 'A valid RISE course ID is required.' }, 400);
  }
  if (!(uploadedFile instanceof File)) {
    return jsonResponse({ error: 'Upload a PDF or DOCX syllabus file.' }, 400);
  }
  if (uploadedFile.size === 0 || uploadedFile.size > 8 * 1024 * 1024) {
    return jsonResponse({ error: 'The syllabus document must be between 1 byte and 8 MB.' }, 413);
  }

  const filename = uploadedFile.name.replace(/[\\/\0]/g, '_').slice(0, 120);
  const extension = filename.toLowerCase().split('.').pop();
  const contentType = extension === 'pdf'
    ? 'application/pdf'
    : extension === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : null;
  if (!contentType) {
    return jsonResponse({ error: 'Only PDF and DOCX syllabus documents are supported.' }, 415);
  }

  const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
  const isPdf = contentType === 'application/pdf' && new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-';
  const isDocx = contentType.includes('wordprocessingml') && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isPdf && !isDocx) {
    return jsonResponse({ error: 'The file contents do not match a PDF or DOCX document.' }, 415);
  }

  const { data: course, error: courseError } = await supabase
    .from('courses')
    .select('id, name')
    .eq('user_id', userId)
    .eq('id', courseId)
    .maybeSingle();
  if (courseError) throw courseError;
  if (!course) return jsonResponse({ error: 'That course is not connected to this RISE account.' }, 404);

  const document = new File([bytes], filename, { type: contentType });
  const syllabusInfo = await extractSyllabusFile(document, course.name, sourceContext);
  return jsonResponse({ syllabusInfo });
}

/** Extracts syllabus HTML/text without saving until the student reviews it. */
async function extractSyllabusText(supabase: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const courseId = typeof body.courseId === 'string' ? body.courseId : '';
  const syllabusText = body.syllabusText;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courseId)) {
    return jsonResponse({ error: 'A valid RISE course ID is required.' }, 400);
  }
  if (typeof syllabusText !== 'string' || !syllabusText.trim() || syllabusText.length > 50_000) {
    return jsonResponse({ error: 'Provide syllabus text between 1 and 50,000 characters.' }, 400);
  }
  const { data: course, error } = await supabase
    .from('courses')
    .select('id, name')
    .eq('id', courseId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!course) return jsonResponse({ error: 'That course is not connected to this RISE account.' }, 404);

  const syllabusInfo = await extractSyllabusInfo(syllabusText, course.name);
  return jsonResponse({ syllabusInfo });
}

/** Scans only the selected course's Canvas pages and relevant course files. */
async function extractSyllabusSources(supabase: SupabaseClient, userId: string, form: FormData) {
  const startedAt = Date.now();
  const courseId = form.get('courseId');
  const canvasCourseId = form.get('canvasCourseId');
  const sourcesValue = form.get('sources');
  const documentsValue = form.get('documents');
  if (typeof courseId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courseId)) {
    return jsonResponse({ error: 'A valid RISE course ID is required.' }, 400);
  }
  if (typeof canvasCourseId !== 'string' || !/^\d+$/.test(canvasCourseId)) {
    return jsonResponse({ error: 'A valid Canvas course ID is required.' }, 400);
  }
  if (typeof sourcesValue !== 'string' || typeof documentsValue !== 'string') {
    return jsonResponse({ error: 'Canvas course sources are missing.' }, 400);
  }

  let textSources: unknown;
  let documentMetadata: unknown;
  try {
    textSources = JSON.parse(sourcesValue);
    documentMetadata = JSON.parse(documentsValue);
  } catch {
    return jsonResponse({ error: 'Canvas course sources are invalid.' }, 400);
  }
  if (!Array.isArray(textSources) || !Array.isArray(documentMetadata)
    || textSources.length > 106 || documentMetadata.length > 5) {
    return jsonResponse({ error: 'The course contains too many syllabus sources to scan at once.' }, 413);
  }

  const { data: course, error: courseError } = await supabase
    .from('courses')
    .select('id, name, canvas_course_id')
    .eq('user_id', userId)
    .eq('id', courseId)
    .maybeSingle();
  if (courseError) throw courseError;
  if (!course || String(course.canvas_course_id) !== canvasCourseId) {
    return jsonResponse({ error: 'That Canvas class is not connected to this RISE account.' }, 404);
  }

  const allMetadata = [...textSources, ...documentMetadata] as Record<string, unknown>[];
  if (allMetadata.some((source) => !source || typeof source !== 'object' || Array.isArray(source))) {
    return jsonResponse({ error: 'Canvas source metadata is invalid.' }, 400);
  }
  if (!allMetadata.length) {
    return jsonResponse({
      error: 'Canvas did not return any readable syllabus pages or documents for this class.',
      code: 'syllabus_sources_missing',
    }, 404);
  }
  const firstSourceTitle = typeof allMetadata[0].title === 'string' ? allMetadata[0].title.slice(0, 100) : 'a Canvas source';
  let allowedOrigin = '';
  try {
    if (typeof allMetadata[0].url !== 'string') throw new Error('Missing URL.');
    allowedOrigin = new URL(allMetadata[0].url).origin;
  } catch {
    return jsonResponse({ error: `The Canvas link for “${firstSourceTitle}” is missing or malformed.` }, 400);
  }
  const allowedPathPrefix = `/courses/${canvasCourseId}/`;
  for (const source of allMetadata) {
    const sourceTitle = typeof source.title === 'string' ? source.title.slice(0, 100) : 'a Canvas source';
    let url: URL;
    try {
      if (typeof source.url !== 'string') throw new Error('Missing URL.');
      url = new URL(source.url);
    } catch {
      return jsonResponse({ error: `The Canvas link for “${sourceTitle}” is missing or malformed.` }, 400);
    }
    if (url.protocol !== 'https:' || url.origin !== allowedOrigin || !url.pathname.startsWith(allowedPathPrefix)) {
      return jsonResponse({ error: `The Canvas link for “${sourceTitle}” does not belong to the selected class.` }, 400);
    }
  }

  let totalTextLength = 0;
  const validatedTextSources = [];
  let pageSourceCount = 0;
  for (const value of textSources) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return jsonResponse({ error: 'Canvas page content is invalid.' }, 400);
    }
    const source = value as Record<string, unknown>;
    if (typeof source.id !== 'string' || typeof source.title !== 'string' || typeof source.text !== 'string'
      || source.id.length > 200 || source.title.length > 240 || source.text.length > 50_000) {
      return jsonResponse({ error: 'Canvas page content is invalid.' }, 400);
    }
    totalTextLength += source.text.length;
    if (totalTextLength > 360_000) return jsonResponse({ error: 'The Canvas course has too much page text to scan at once.' }, 413);
    if (source.type !== undefined && typeof source.type !== 'string') {
      return jsonResponse({ error: 'Canvas page type is invalid.' }, 400);
    }
    if (source.type === 'Canvas page') {
      pageSourceCount += 1;
      if (pageSourceCount > 100) return jsonResponse({ error: 'The Canvas course has too many pages to scan at once.' }, 413);
    }
    validatedTextSources.push({
      id: source.id,
      title: source.title,
      url: String(source.url),
      type: typeof source.type === 'string' ? source.type : 'Canvas page',
      text: source.text,
    });
  }

  let documentBytes = 0;
  const validatedDocuments: { id: string; title: string; url: string; type: string; file: File }[] = [];
  for (const value of documentMetadata) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return jsonResponse({ error: 'Canvas document metadata is invalid.' }, 400);
    }
    const metadata = value as Record<string, unknown>;
    if (typeof metadata.id !== 'string' || typeof metadata.title !== 'string' || metadata.title.length > 240
      || (metadata.type !== 'PDF' && metadata.type !== 'DOCX')
      || typeof metadata.form_key !== 'string' || !/^document_\d+$/.test(metadata.form_key)) {
      return jsonResponse({ error: 'Canvas document metadata is invalid.' }, 400);
    }
    const uploadedFile = form.get(metadata.form_key);
    if (!(uploadedFile instanceof File) || uploadedFile.size === 0) {
      return jsonResponse({ error: 'A Canvas course document could not be read.' }, 400);
    }
    const extension = uploadedFile.name.toLowerCase().split('.').pop();
    const expectedType = extension === 'pdf' ? 'application/pdf'
      : extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : null;
    if (!expectedType || uploadedFile.type !== expectedType) {
      return jsonResponse({ error: 'Only PDF and DOCX course files can be scanned.' }, 415);
    }
    documentBytes += uploadedFile.size;
    if (documentBytes > 8 * 1024 * 1024) return jsonResponse({ error: 'Course documents exceed the 8 MB scan limit.' }, 413);
    const uploadedBytes = new Uint8Array(await uploadedFile.arrayBuffer());
    const isPdf = expectedType === 'application/pdf' && new TextDecoder().decode(uploadedBytes.slice(0, 5)) === '%PDF-';
    const isDocx = expectedType.includes('wordprocessingml') && uploadedBytes[0] === 0x50 && uploadedBytes[1] === 0x4b;
    if (!isPdf && !isDocx) return jsonResponse({ error: 'A Canvas file is not a valid PDF or DOCX document.' }, 415);
    validatedDocuments.push({
      id: metadata.id,
      title: metadata.title,
      url: String(metadata.url),
      type: metadata.type === 'PDF' ? 'PDF' : 'DOCX',
      file: new File([uploadedBytes], uploadedFile.name.replace(/[\\/\0]/g, '_').slice(0, 120), { type: expectedType }),
    });
  }

  if (!validatedTextSources.length && !validatedDocuments.length) {
    return jsonResponse({ error: 'No readable syllabus-related pages or files were found in this class.' }, 404);
  }

  const preparedAt = Date.now();
  const syllabusInfo = await extractSyllabusBundle(course.name, validatedTextSources, validatedDocuments);
  console.log(`[syllabus-scan] prepare_ms=${preparedAt - startedAt} total_ms=${Date.now() - startedAt}`
    + ` pages=${validatedTextSources.length} page_chars=${totalTextLength}`
    + ` documents=${validatedDocuments.length} document_bytes=${documentBytes}`);
  const primary = allMetadata.find((source) => source.id === syllabusInfo.primary_source_id);
  const { primary_source_id: _primarySourceId, ...fields } = syllabusInfo;
  return jsonResponse({
    syllabusInfo: fields,
    primarySource: primary ? { title: primary.title, url: primary.url, type: primary.type } : null,
    scannedSourceCount: validatedTextSources.length,
    scannedDocumentCount: validatedDocuments.length,
  });
}

async function savePrototypeRun(
  supabase: SupabaseClient,
  values: {
    canvasCourseId: string | null;
    courseName: string;
    sourceType: 'text' | 'pdf' | 'docx';
    sourceName: string | null;
    inputCharacterCount: number;
    syllabusInfo: Awaited<ReturnType<typeof extractSyllabusInfo>>;
  },
) {
  const { data, error } = await supabase
    .from('syllabus_prototype_runs')
    .insert({
      canvas_course_id: values.canvasCourseId,
      course_name: values.courseName,
      source_type: values.sourceType,
      source_name: values.sourceName,
      input_character_count: values.inputCharacterCount,
      extracted_info: values.syllabusInfo,
    })
    .select('id, created_at')
    .single();
  if (error) throw error;
  return data;
}

async function saveExtractedSyllabus(supabase: SupabaseClient, userId: string, courseCode: string, syllabusInfo: Awaited<ReturnType<typeof extractSyllabusInfo>>) {
  const { data: syllabusId, error } = await supabase.rpc('save_extracted_syllabus', {
    p_user_id: userId,
    p_course_code: courseCode,
    p_info: syllabusInfo,
  });
  if (error) throw error;
  return syllabusId as string;
}

async function saveManualSyllabus(supabase: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const courseId = typeof body.courseId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.courseId)
    ? body.courseId
    : '';
  const source = body.syllabusInfo;
  if (!courseId || !source || typeof source !== 'object' || Array.isArray(source)) {
    return jsonResponse({ error: 'A RISE course ID and syllabus details are required.' }, 400);
  }
  const info = source as Record<string, unknown>;
  const text = (key: string, max: number) => typeof info[key] === 'string' ? (info[key] as string).trim().slice(0, max) || null : null;
  const gradingMethod = ['weighted_categories', 'points', 'other'].includes(String(info.grading_method))
    ? String(info.grading_method)
    : 'points';
  const officeHours = Array.isArray(info.office_hours) ? info.office_hours.map((entry) => {
    const item = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry as Record<string, unknown> : {};
    const day = item.day_of_week;
    const dayOfWeek = typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6 ? day : null;
    const time = (key: string) => typeof item[key] === 'string' && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(item[key] as string)
      ? (item[key] as string).slice(0, 8)
      : null;
    return {
      day_of_week: dayOfWeek,
      start_time: time('start_time'),
      end_time: time('end_time'),
      office_location: typeof item.office_location === 'string' ? item.office_location.trim().slice(0, 500) || null : null,
      required_booking: item.required_booking === true,
      booking_link: typeof item.booking_link === 'string' ? item.booking_link.trim().slice(0, 2000) || null : null,
    };
  }) : [];
  if (officeHours.some((item) => {
    const appointmentOnly = item.required_booking && item.day_of_week == null && !item.start_time && !item.end_time;
    return !appointmentOnly && (item.day_of_week == null || !item.start_time || !item.end_time);
  })) {
    return jsonResponse({ error: 'Each office-hours entry needs a day, start time, and end time, unless it is by appointment.' }, 400);
  }
  const topics = gradingMethod === 'weighted_categories' && Array.isArray(info.topics)
    ? info.topics.map((entry) => {
      const item = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry as Record<string, unknown> : {};
      const percentage = typeof item.percentage === 'number' && item.percentage >= 0 && item.percentage <= 100 ? item.percentage : null;
      const totalCount = typeof item.total_count === 'number' && Number.isInteger(item.total_count) && item.total_count > 0 ? item.total_count : null;
      return {
        title: typeof item.title === 'string' ? item.title.trim().slice(0, 100) || null : null,
        percentage,
        total_count: totalCount,
      };
    })
    : [];
  if (topics.some((item) => !item.title || item.percentage == null)) {
    return jsonResponse({ error: 'Each grading topic needs a title and a percentage from 0 to 100.' }, 400);
  }
  const { data: syllabusId, error } = await supabase.rpc('save_manual_syllabus_by_course_id', {
    p_user_id: userId,
    p_course_id: courseId,
    p_info: {
      late_work: text('late_work', 10000),
      professor_name: text('professor_name', 200),
      professor_email: text('professor_email', 254),
      class_location: text('class_location', 500),
      grading_method: gradingMethod,
      office_hours: officeHours,
      topics,
    },
  });
  if (error) throw error;
  return jsonResponse({ saved: true, syllabusId });
}

async function extractPrototypeText(supabase: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const syllabusText = body.syllabusText;
  const courseName = typeof body.courseName === 'string' ? body.courseName.trim().slice(0, 500) : '';
  const canvasCourseId = typeof body.canvasCourseId === 'string'
    ? body.canvasCourseId.slice(0, 100)
    : null;
  const sourceName = typeof body.sourceName === 'string' ? body.sourceName.slice(0, 120) : null;
  const courseCode = typeof body.courseCode === 'string' ? body.courseCode.trim().slice(0, 100) : '';
  if (typeof syllabusText !== 'string' || !syllabusText.trim() || syllabusText.length > 50_000) {
    return jsonResponse({ error: 'Provide syllabus text between 1 and 50,000 characters.' }, 400);
  }
  if (!courseName) return jsonResponse({ error: 'A course name is required.' }, 400);
  if (!courseCode) return jsonResponse({ error: 'A course code is required to link this syllabus to your course.' }, 400);

  const syllabusInfo = await extractSyllabusInfo(syllabusText, courseName);
  const syllabusId = await saveExtractedSyllabus(supabase, userId, courseCode, syllabusInfo);
  const run = await savePrototypeRun(supabase, {
    canvasCourseId,
    courseName,
    sourceType: 'text',
    sourceName,
    inputCharacterCount: syllabusText.length,
    syllabusInfo,
  });
  return jsonResponse({ run, syllabusId, syllabusInfo });
}

async function extractPrototypeDocument(supabase: SupabaseClient, userId: string, form: FormData) {
  const courseNameValue = form.get('courseName');
  const courseName = typeof courseNameValue === 'string' ? courseNameValue.trim().slice(0, 500) : '';
  const courseIdValue = form.get('canvasCourseId');
  const canvasCourseId = typeof courseIdValue === 'string' ? courseIdValue.slice(0, 100) : null;
  const courseCodeValue = form.get('courseCode');
  const courseCode = typeof courseCodeValue === 'string' ? courseCodeValue.trim().slice(0, 100) : '';
  const uploadedFile = form.get('file');
  if (!courseName) return jsonResponse({ error: 'A course name is required.' }, 400);
  if (!courseCode) return jsonResponse({ error: 'A course code is required to link this syllabus to your course.' }, 400);
  if (!(uploadedFile instanceof File)) {
    return jsonResponse({ error: 'Upload a PDF or DOCX syllabus file.' }, 400);
  }
  if (uploadedFile.size === 0 || uploadedFile.size > 8 * 1024 * 1024) {
    return jsonResponse({ error: 'The syllabus document must be between 1 byte and 8 MB.' }, 413);
  }

  const filename = uploadedFile.name.replace(/[\\/\0]/g, '_').slice(0, 120);
  const extension = filename.toLowerCase().split('.').pop();
  const contentType = extension === 'pdf'
    ? 'application/pdf'
    : extension === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : null;
  if (!contentType) return jsonResponse({ error: 'Only PDF and DOCX files are supported.' }, 415);

  const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
  const isPdf = contentType === 'application/pdf' && new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-';
  const isDocx = contentType.includes('wordprocessingml') && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isPdf && !isDocx) {
    return jsonResponse({ error: 'The file contents do not match a PDF or DOCX document.' }, 415);
  }

  const document = new File([bytes], filename, { type: contentType });
  const syllabusInfo = await extractSyllabusFile(document, courseName);
  const syllabusId = await saveExtractedSyllabus(supabase, userId, courseCode, syllabusInfo);
  const run = await savePrototypeRun(supabase, {
    canvasCourseId,
    courseName,
    sourceType: extension as 'pdf' | 'docx',
    sourceName: filename,
    inputCharacterCount: 0,
    syllabusInfo,
  });
  return jsonResponse({ run, syllabusId, syllabusInfo });
}

// Same model as the other assignment functions; an environment variable can
// override it if the team changes models.
const ATTACHMENT_MODEL = Deno.env.get('ATTACHMENT_MODEL') ?? 'claude-haiku-5-5';

const AttachmentSchema = z.object({ instructions: z.string() });

/**
 * Which of these assignments have files or module pages Rise hasn't read yet,
 * and which of them are missing (#200). Only unfinished work that isn't long
 * past due, so a first sync doesn't send a whole old term to the AI.
 */
async function listAssignmentsNeedingFiles(supabase: SupabaseClient, userId: string, body: unknown) {
  const linked = parseAssignmentFiles(body).filter((assignment) => assignment.fileIds.length > 0);

  // With AI off in Settings, nothing is downloaded or sent to Claude. Files
  // stay unread, so they're read once the student turns AI back on.
  if (await isAiDisabled(supabase, userId)) {
    return jsonResponse({ assignments: [] });
  }

  if (linked.length === 0) {
    return jsonResponse({ assignments: [] });
  }

  const { data, error } = await supabase
    .from('assignments')
    .select('canvas_assignment_id, attachment_file_ids, due_at')
    .eq('user_id', userId)
    .eq('completed', false)
    .is('removed_at', null)
    .in('canvas_assignment_id', linked.map((assignment) => assignment.canvasAssignmentId));

  if (error) throw error;

  const oldestDue = Date.now() - READ_FILES_AFTER_DUE_MS;
  const saved = new Map(
    (data ?? [])
      .filter((row) => !row.due_at || Date.parse(row.due_at) > oldestDue)
      .map((row) => [row.canvas_assignment_id, (row.attachment_file_ids ?? []) as string[]]),
  );

  return jsonResponse({
    assignments: linked
      .filter((assignment) => saved.has(assignment.canvasAssignmentId))
      .map((assignment) => ({
        ...assignment,
        missing: planRead(saved.get(assignment.canvasAssignmentId)!, assignment.fileIds).missing,
      }))
      .filter((assignment) => assignment.missing.length > 0),
  });
}

function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

/**
 * One uploaded file as something Claude can read, or null if it never can be
 * (an unsupported type, too big, or a broken Word or PowerPoint file).
 */
async function toClaudeContent(file: File): Promise<Anthropic.ContentBlockParam | null> {
  if (file.size === 0 || file.size > MAX_FILE_BYTES) return null;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name.replace(/[\\/\0]/g, '_').slice(0, 120);
  const kind = getFileKind(name, bytes);

  if (kind === 'pdf') {
    return {
      type: 'document',
      title: name,
      source: { type: 'base64', media_type: 'application/pdf', data: toBase64(bytes) },
    };
  }

  if (kind === 'image') {
    return { type: 'image', source: { type: 'base64', media_type: getImageType(name), data: toBase64(bytes) } };
  }

  if (kind === 'docx' || kind === 'pptx') {
    try {
      const text = officeText(kind, unzipSync(bytes)).slice(0, 40_000);
      return text ? { type: 'text', text: `File "${name}":\n${text}` } : null;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Reads the files and module pages sent for one assignment and saves what
 * they ask the student to do (#200). Each source is read on its own, so one
 * broken file doesn't stop the others. Form fields:
 *   fileIds         every source the assignment links, as JSON
 *   skipped         sources the extension can never read, as JSON
 *   page:<id>       a module page's text
 *   file:<id>       a file, or a file linked inside page <id>
 */
async function readAssignmentFiles(supabase: SupabaseClient, userId: string, form: FormData) {
  // Nothing is sent to Claude, or marked as read, while AI is off in Settings.
  const aiOff = await checkAiEnabled(supabase, userId);
  if (aiOff) return aiOff;

  const canvasAssignmentId = String(form.get('canvasAssignmentId') ?? '');
  let linked: string[];
  let skipped: string[];

  try {
    linked = normalizeFileIds(JSON.parse(String(form.get('fileIds') ?? '[]')));
    skipped = normalizeFileIds(JSON.parse(String(form.get('skipped') ?? '[]')));
  } catch {
    return jsonResponse({ error: 'Expected the Canvas file IDs.' }, 400);
  }

  if (!/^\d+$/.test(canvasAssignmentId) || linked.length === 0) {
    return jsonResponse({ error: 'Expected a Canvas assignment and its files.' }, 400);
  }

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    return jsonResponse({ error: 'Reading files is not set up yet.', code: 'ai_unavailable' }, 503);
  }

  const { data: assignment, error } = await supabase
    .from('assignments')
    .select('id, title, attachment_text, attachment_file_ids, courses(name), assignment_microtasks(id, completed)')
    .eq('user_id', userId)
    .eq('canvas_assignment_id', canvasAssignmentId)
    .is('removed_at', null)
    .maybeSingle();

  if (error) throw error;
  if (!assignment) {
    return jsonResponse({ error: 'Assignment is unavailable.' }, 404);
  }

  // Group what was sent by the source it came from.
  const sources = new Map<string, { pages: string[]; files: File[] }>();
  for (const [key, value] of form.entries()) {
    const split = key.indexOf(':');
    const kind = key.slice(0, split);
    const id = key.slice(split + 1);
    if ((kind !== 'page' && kind !== 'file') || !linked.includes(id)) continue;

    const source = sources.get(id) ?? { pages: [], files: [] };
    if (kind === 'page' && typeof value === 'string') source.pages.push(value.slice(0, 20_000));
    if (kind === 'file' && value instanceof File) source.files.push(value);
    sources.set(id, source);
  }

  const anthropic = new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 });
  const course = (assignment.courses as { name?: string } | null)?.name;
  const read = { ids: [...skipped.filter((id) => linked.includes(id))], texts: [] as string[] };

  for (const [id, source] of sources) {
    const blocks = [
      ...source.pages.map((page): Anthropic.ContentBlockParam => ({ type: 'text', text: page })),
      ...(await Promise.all(source.files.slice(0, MAX_ASSIGNMENT_FILES).map(toClaudeContent)))
        .filter((block): block is Anthropic.ContentBlockParam => block !== null),
    ];

    if (blocks.length === 0) {
      // Nothing readable in it, now or later.
      read.ids.push(id);
      continue;
    }

    try {
      const response = await anthropic.messages.parse({
        model: ATTACHMENT_MODEL,
        max_tokens: 2000,
        output_config: { effort: 'low', format: zodOutputFormat(AttachmentSchema) },
        system: ATTACHMENT_SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: [...blocks, { type: 'text', text: `Assignment: ${assignment.title}${course ? ` (${course})` : ''}` }],
        }],
      });

      const text = readAttachmentText(response.parsed_output?.instructions);
      if (text) read.texts.push(text);
      read.ids.push(id);
    } catch (readError) {
      // Claude rejecting the file (e.g. a corrupted PDF) won't change, so
      // remember it. Anything else, like a timeout, is tried on the next sync.
      if (readError instanceof Anthropic.BadRequestError) read.ids.push(id);
      else console.error('Could not read an attached file:', readError instanceof Error ? readError.name : readError);
    }
  }

  const saved = {
    ids: (assignment.attachment_file_ids ?? []) as string[],
    text: assignment.attachment_text as string | null,
  };
  const plan = planRead(saved.ids, linked);
  const merged = mergeRead(saved, plan, linked, read);
  const instructionsChanged = merged.text !== saved.text;

  // New instructions mean a new estimate and plan. A plan the student hasn't
  // started yet, e.g. one made before the files were read, is made again;
  // one with progress is kept so their work isn't lost.
  const tasks = (assignment.assignment_microtasks ?? []) as { completed: boolean }[];
  const started = tasks.some((task) => task.completed);

  if (instructionsChanged && tasks.length > 0 && !started) {
    const { error: deleteError } = await supabase
      .from('assignment_microtasks')
      .delete()
      .eq('assignment_id', assignment.id);

    if (deleteError) throw deleteError;
  }

  const { error: saveError } = await supabase
    .from('assignments')
    .update({
      attachment_text: merged.text,
      attachment_file_ids: merged.ids,
      ...(instructionsChanged && !started
        ? { estimated_minutes: null, kind: null, estimated_at: null, estimate_basis: null }
        : {}),
    })
    .eq('id', assignment.id);

  if (saveError) throw saveError;

  return jsonResponse({ read: read.ids });
}

/**
 * Messages the student approved with "Send in Canvas" (Ask for an extension)
 * that the extension should send now. Each is marked as taken first, so two
 * syncs can't send the same message; one taken but never reported on is
 * offered again after RECLAIM_AFTER_MS.
 */
async function claimCanvasMessages(supabase: SupabaseClient, userId: string) {
  const now = new Date();
  const stale = new Date(now.getTime() - RECLAIM_AFTER_MS).toISOString();

  const { data, error } = await supabase
    .from('canvas_message_requests')
    .update({ status: 'sending', claimed_at: now.toISOString() })
    .eq('user_id', userId)
    .or(`status.eq.waiting,and(status.eq.sending,claimed_at.lt."${stale}")`)
    .select('id, subject, body, course_id, courses(canvas_course_id)');

  if (error) throw error;

  type Row = {
    id: string;
    subject: string;
    body: string;
    course_id: string;
    courses: { canvas_course_id: string | null } | null;
  };

  const rows = ((data ?? []) as unknown as Row[]).filter((row) => row.courses?.canvas_course_id);

  // The syllabus's professor picks the right teacher when a class has more
  // than one. It's looked up on its own and is optional: without it the
  // message goes to the class's teacher, so sending never depends on it.
  const professors = new Map<string, string>();
  if (rows.length > 0) {
    const { data: syllabi, error: syllabusError } = await supabase
      .from('syllabi')
      .select('course_id, professor_name')
      .in('course_id', [...new Set(rows.map((row) => row.course_id))]);

    if (syllabusError) {
      console.error('claimCanvasMessages: no professor names, sending to the class teacher:', syllabusError.message);
    }

    for (const syllabus of syllabi ?? []) {
      if (syllabus.professor_name) professors.set(syllabus.course_id, syllabus.professor_name);
    }
  }

  return jsonResponse({
    messages: rows.map((row) => ({
      id: row.id,
      canvasCourseId: row.courses!.canvas_course_id,
      professorName: professors.get(row.course_id) ?? null,
      subject: row.subject,
      body: row.body,
    })),
  });
}

/** The extension reports whether a taken message was sent in Canvas. */
async function saveCanvasMessageResult(supabase: SupabaseClient, userId: string, body: unknown) {
  const result = parseCanvasMessageResult(body);

  const { data, error } = await supabase
    .from('canvas_message_requests')
    .update(
      result.sent
        ? { status: 'sent', sent_at: new Date().toISOString(), error: null }
        : { status: 'failed', error: result.error },
    )
    .eq('id', result.id)
    .eq('user_id', userId)
    .eq('status', 'sending')
    .select('id');

  if (error) throw error;

  return jsonResponse({ saved: (data ?? []).length > 0 });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabase = createAdminClient();
    const documentAction = req.headers.get('x-rise-extension-action');
    if (documentAction === 'prototypeExtractSyllabusDocument') {
      const tokenUser = await findTokenUser(supabase, req.headers.get('x-rise-extension-token'));
      if (!tokenUser) {
        return jsonResponse({ error: 'Reconnect the extension to your Rise account.', code: 'reconnect_required' }, 401);
      }
      const aiOffResponse = await checkAiEnabled(supabase, tokenUser.userId);
      if (aiOffResponse) return aiOffResponse;
      if (!req.headers.get('content-type')?.includes('multipart/form-data')) {
        return jsonResponse({ error: 'Upload the document as multipart form data.' }, 400);
      }
      const contentLength = Number(req.headers.get('content-length') || 0);
      if (contentLength > 9 * 1024 * 1024) {
        return jsonResponse({ error: 'The document upload exceeds the 8 MB limit.' }, 413);
      }
      return await extractPrototypeDocument(supabase, tokenUser.userId, await req.formData());
    }
    if (documentAction === 'readAssignmentFiles') {
      if (!req.headers.get('content-type')?.includes('multipart/form-data')) {
        return jsonResponse({ error: 'Upload the files as multipart form data.' }, 400);
      }
      if (Number(req.headers.get('content-length') || 0) > MAX_UPLOAD_BYTES) {
        return jsonResponse({ error: 'The files are too large to read.' }, 413);
      }
      const tokenUser = await findTokenUser(supabase, req.headers.get('x-rise-extension-token'));
      if (!tokenUser) {
        return jsonResponse({ error: 'Reconnect the extension to your Rise account.', code: 'reconnect_required' }, 401);
      }
      const aiOffResponse = await checkAiEnabled(supabase, tokenUser.userId);
      if (aiOffResponse) return aiOffResponse;
      return await readAssignmentFiles(supabase, tokenUser.userId, await req.formData());
    }
    if (documentAction === 'extractSyllabusDocument') {
      if (!req.headers.get('content-type')?.includes('multipart/form-data')) {
        return jsonResponse({ error: 'Upload the document as multipart form data.' }, 400);
      }
      const contentLength = Number(req.headers.get('content-length') || 0);
      if (contentLength > 9 * 1024 * 1024) {
        return jsonResponse({ error: 'The document upload exceeds the 8 MB limit.' }, 413);
      }
      const tokenUser = await findTokenUser(supabase, req.headers.get('x-rise-extension-token'));
      if (!tokenUser) {
        return jsonResponse(
          { error: 'Reconnect the extension to your Rise account.', code: 'reconnect_required' },
          401,
        );
      }
      const aiOffResponse = await checkAiEnabled(supabase, tokenUser.userId);
      if (aiOffResponse) return aiOffResponse;
      return await extractSyllabusDocument(supabase, tokenUser.userId, await req.formData());
    }
    if (documentAction === 'extractSyllabusSources') {
      if (!req.headers.get('content-type')?.includes('multipart/form-data')) {
        return jsonResponse({ error: 'Upload the Canvas source bundle as multipart form data.' }, 400);
      }
      const contentLength = Number(req.headers.get('content-length') || 0);
      if (contentLength > 9 * 1024 * 1024) {
        return jsonResponse({ error: 'The Canvas source bundle exceeds the 8 MB document limit.' }, 413);
      }
      const tokenUser = await findTokenUser(supabase, req.headers.get('x-rise-extension-token'));
      if (!tokenUser) {
        return jsonResponse({ error: 'Reconnect the extension to your Rise account.', code: 'reconnect_required' }, 401);
      }
      const aiOffResponse = await checkAiEnabled(supabase, tokenUser.userId);
      if (aiOffResponse) return aiOffResponse;
      return await extractSyllabusSources(supabase, tokenUser.userId, await req.formData());
    }

    const body = await req.json();

    if (body?.action === 'prototypeExtractSyllabusText') {
      const tokenUser = await findTokenUser(supabase, req.headers.get('x-rise-extension-token'));
      if (!tokenUser) {
        return jsonResponse({ error: 'Reconnect the extension to your Rise account.', code: 'reconnect_required' }, 401);
      }
      const aiOffResponse = await checkAiEnabled(supabase, tokenUser.userId);
      if (aiOffResponse) return aiOffResponse;
      return await extractPrototypeText(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'pair') {
      return await pairExtension(supabase, body);
    }

    const tokenUser = await findTokenUser(supabase, req.headers.get('x-rise-extension-token'));

    if (!tokenUser) {
      return jsonResponse(
        { error: 'Reconnect the extension to your Rise account.', code: 'reconnect_required' },
        401,
      );
    }

    if (body?.action === 'sync') {
      return await syncCanvas(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'claimCanvasMessages') {
      return await claimCanvasMessages(supabase, tokenUser.userId);
    }

    if (body?.action === 'canvasMessageResult') {
      return await saveCanvasMessageResult(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'assignmentsNeedingFiles') {
      return await listAssignmentsNeedingFiles(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'extractSyllabusText') {
      const aiOffResponse = await checkAiEnabled(supabase, tokenUser.userId);
      if (aiOffResponse) return aiOffResponse;
      return await extractSyllabusText(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'saveManualSyllabus') {
      return await saveManualSyllabus(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'courses') {
      return await listCourses(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'missingSyllabusCourses') {
      return await listMissingSyllabusCourses(supabase, tokenUser.userId);
    }

    // Lets the extension fade AI Extract when the student turned AI off.
    if (body?.action === 'aiStatus') {
      return jsonResponse({ aiDisabled: await isAiDisabled(supabase, tokenUser.userId) });
    }

    if (body?.action === 'saveCourseChoices') {
      return await saveCourseChoices(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'saveSyllabusReview') {
      return await saveSyllabusReview(supabase, tokenUser.userId, body);
    }

    if (body?.action === 'disconnect') {
      const { error } = await supabase
        .from('extension_tokens')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', tokenUser.tokenId);

      if (error) {
        throw error;
      }

      return jsonResponse({ disconnected: true });
    }

    return jsonResponse({ error: 'Unknown action' }, 400);
  } catch (error) {
    if (error instanceof InvalidPayloadError) {
      return jsonResponse({ error: error.message }, 400);
    }

    console.error('canvas-extension failed:', error);
    // Show the actual exception only in local development so testing failures
    // are actionable without exposing backend details in production.
    const message = isLocalSupabaseRuntime() && error instanceof Error
      ? `Local function error: ${error.message}`
      : 'Something went wrong. Please try again.';
    return jsonResponse({ error: message }, 500);
  }
});
