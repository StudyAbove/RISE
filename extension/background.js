// Service worker: opens the welcome page on install, keeps Canvas synced in
// the background, and talks to the Rise backend (the canvas-extension Edge
// Function) for the Canvas pages and popup.

importScripts('config.js', 'content/canvasApi.js');

const FUNCTION_PATH = '/functions/v1/canvas-extension';
const AUTO_SYNC_ALARM = 'rise-auto-sync';
// How often to check for emails the student approved with "Send in Canvas".
const CANVAS_MESSAGES_ALARM = 'rise-canvas-messages';
const CANVAS_MESSAGES_MINUTES = 2;

// How often Rise checks Canvas on its own, and how recent a sync must be for
// opening Canvas not to start another one.
const AUTO_SYNC_MINUTES = 30;
const SYNC_FRESH_MS = 10 * 60 * 1000;

let syncInProgress = null;
const syllabusCourseScans = new Map();

/** Calls the canvas-extension function and throws its error message on failure. */
async function callRise(body, token) {
  const headers = { 'Content-Type': 'application/json' };

  if (token) {
    headers['x-rise-extension-token'] = token;
  }

  let response;

  try {
    response = await fetch(self.RISE_CONFIG.supabaseUrl + FUNCTION_PATH, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Rise couldn't be reached. Check your internet connection.");
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.code = data.code;

    // The token was revoked (e.g. disconnected), so the student must pair again.
    if (error.code === 'reconnect_required') {
      await chrome.storage.local.remove(['token', 'lastSync']);
    }

    throw error;
  }

  return data;
}

async function callRiseFormData(formData, action, token) {
  const headers = { 'x-rise-extension-action': action };
  if (token) headers['x-rise-extension-token'] = token;
  let response;
  try {
    response = await fetch(self.RISE_CONFIG.supabaseUrl + FUNCTION_PATH, {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch {
    throw new Error("Rise couldn't be reached. Check your internet connection.");
  }
  const responseText = await response.text();
  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    data = { error: `The scan request returned an unreadable response (HTTP ${response.status}).` };
  }
  if (!response.ok) {
    const error = new Error(data.error || `The scan request failed (HTTP ${response.status}).`);
    error.code = data.code;
    if (error.code === 'reconnect_required') await chrome.storage.local.remove(['token', 'lastSync']);
    throw error;
  }
  return data;
}

/**
 * Whether the student has AI turned on in the RISE app's Settings:
 * 'on', 'off', or 'unknown' when RISE can't say (offline, older backend).
 * Only 'off' stops AI work here; the server still refuses it when AI is off.
 */
async function getAiStatus() {
  let status = 'unknown';
  try {
    const { aiDisabled } = await callRise({ action: 'aiStatus' }, await getToken());
    if (aiDisabled === false) status = 'on';
    if (aiDisabled === true) status = 'off';
  } catch {
    // Stays 'unknown'.
  }
  lastKnownAiStatus = status;
  return status;
}

// The last answer, for checks that can't wait on the network. Lost when the
// service worker sleeps; the syllabus screen asks again each time it opens.
let lastKnownAiStatus = null;

function aiDisabledError() {
  return Object.assign(
    new Error('AI functionality is turned off in the app. Manual Input is required.'),
    { code: 'ai_disabled' },
  );
}

async function getToken() {
  const { token } = await chrome.storage.local.get('token');

  if (!token) {
    const error = new Error('Connect the extension to Rise first.');
    error.code = 'reconnect_required';
    throw error;
  }

  return token;
}

/** Sends collected Canvas data to Rise and remembers the result for the popup. */
async function sendSync(payload) {
  try {
    const result = await callRise({ action: 'sync', ...payload }, await getToken());

    await chrome.storage.local.set({
      lastSync: { at: result.syncedAt, courses: result.courses, assignments: result.assignments },
      lastSyncError: null,
    });

    return result;
  } catch (error) {
    // Canvas being signed out isn't a Rise problem; the next visit fixes it.
    if (error.code !== 'canvas_signed_out') {
      await chrome.storage.local.set({ lastSyncError: error.message });
    }

    throw error;
  }
}

/**
 * Reads Canvas from here and syncs it. Only one sync runs at a time; extra
 * requests wait for the one in progress.
 */
function syncFromCanvas(origin) {
  syncInProgress ??= (async () => {
    try {
      await chrome.storage.local.set({ canvasOrigin: origin });
      const payload = await RiseCanvasApi.collect(origin);
      const result = await sendSync(payload);

      // Runs after the sync is reported, so these never slow it down.
      readAttachedFiles(origin, payload).catch(() => {});
      sendApprovedMessages(origin).catch(() => {});
      return result;
    } finally {
      syncInProgress = null;
    }
  })();

  return syncInProgress;
}

/**
 * Module pages and files for assignments that have no description or linked
 * files, e.g. a "Project3" page for "Project 3" (#200). Only unfinished work
 * that isn't long past due, so old assignments don't cost a lookup.
 */
async function findModuleSourcesForEmpty(origin, { assignments, courses }) {
  const oldestDue = Date.now() - 24 * 60 * 60 * 1000;
  const byCourse = new Map();

  for (const assignment of assignments) {
    const isEmpty = !assignment.description && assignment.fileIds.length === 0 && !assignment.submitted;
    const isCurrent = !assignment.dueAt || Date.parse(assignment.dueAt) > oldestDue;
    if (!isEmpty || !isCurrent) continue;
    byCourse.set(assignment.courseId, [...(byCourse.get(assignment.courseId) || []), assignment]);
  }

  const found = new Map();
  for (const [courseId, courseAssignments] of byCourse) {
    const code = courses.find((course) => course.id === courseId)?.code || '';
    const sources = await RiseCanvasApi.findModuleSources(origin, courseId, courseAssignments, code).catch(() => new Map());
    for (const [id, ids] of sources) found.set(id, ids);
  }

  return found;
}

// Assignments read per sync, so one sync never runs long; the rest are read on
// the next ones. The upload limit leaves room for the form.
const MAX_FILE_READS_PER_SYNC = 10;
const MAX_UPLOAD_BYTES = 8.5 * 1024 * 1024;
let readingFiles = false;

/**
 * Downloads what Rise still needs for one assignment, one source at a time,
 * so one broken or slow file doesn't stop the rest. Returns the form to send,
 * or null if nothing could be prepared this time.
 */
async function prepareSources(origin, assignment) {
  const form = new FormData();
  form.set('canvasAssignmentId', assignment.canvasAssignmentId);
  form.set('fileIds', JSON.stringify(assignment.fileIds));

  const skipped = [];
  let totalBytes = 0;
  let added = 0;

  // A file Rise can't use (wrong type, too big) is skipped for good; a failed
  // download is left out, so it's tried again on the next sync.
  const download = (fileId) => RiseCanvasApi.downloadAssignmentFile(origin, fileId)
    .then((file) => file ?? 'skip')
    .catch((error) => {
      console.warn('Rise could not download an attached file:', error);
      return null;
    });

  // A file over the upload limit waits for the next sync instead of being
  // marked as read; the first source always fits.
  const fits = (bytes) => added === 0 || totalBytes + bytes <= MAX_UPLOAD_BYTES;

  for (const id of assignment.missing) {
    if (id.startsWith('page:')) {
      const page = await RiseCanvasApi.readCoursePage(origin, assignment.courseId, id.slice(5)).catch(() => null);
      if (!page) continue;

      form.append(`page:${id}`, `Page "${page.title}":\n${page.text}`);
      added += 1;

      // Files linked inside the page are read along with it, while they fit.
      for (const fileId of page.fileIds) {
        const file = await download(fileId);
        if (file && file !== 'skip' && totalBytes + file.blob.size <= MAX_UPLOAD_BYTES) {
          totalBytes += file.blob.size;
          form.append(`file:${id}`, file.blob, file.name);
        }
      }
      continue;
    }

    const file = await download(id);
    if (file === 'skip') {
      skipped.push(id);
    } else if (file && fits(file.blob.size)) {
      totalBytes += file.blob.size;
      added += 1;
      form.append(`file:${id}`, file.blob, file.name);
    }
  }

  form.set('skipped', JSON.stringify(skipped));
  return added > 0 || skipped.length > 0 ? form : null;
}

/**
 * Sends Rise the files and module pages with assignment instructions, so the
 * estimate and microtasks can use them (#200). Rise says which are still
 * missing, so each is read only once.
 */
async function readAttachedFiles(origin, payload) {
  if (readingFiles) return;
  readingFiles = true;

  try {
    // Files are read with AI, so skip them when AI is turned off.
    if (await getAiStatus() === 'off') return;

    const token = await getToken();
    const moduleSources = await findModuleSourcesForEmpty(origin, payload);
    const linked = payload.assignments
      .map((assignment) => ({
        canvasAssignmentId: String(assignment.id),
        fileIds: assignment.fileIds.length ? assignment.fileIds : moduleSources.get(String(assignment.id)) || [],
      }))
      .filter((assignment) => assignment.fileIds.length > 0)
      .slice(0, 300);

    if (linked.length === 0) return;

    const { assignments: needed } = await callRise({ action: 'assignmentsNeedingFiles', assignments: linked }, token);
    const courseIds = new Map(payload.assignments.map((assignment) => [String(assignment.id), assignment.courseId]));

    for (const assignment of needed.slice(0, MAX_FILE_READS_PER_SYNC)) {
      try {
        const form = await prepareSources(origin, { ...assignment, courseId: courseIds.get(assignment.canvasAssignmentId) });
        if (form) await callRiseFormData(form, 'readAssignmentFiles', token);
      } catch (error) {
        // Try this assignment again on the next sync. Saved so a problem can
        // be found from the extension's service worker console.
        console.warn('Rise could not read attached files:', error);
        await chrome.storage.local.set({ lastFileReadError: { at: new Date().toISOString(), message: error.message } });
      }
    }
  } finally {
    readingFiles = false;
  }
}

let sendingMessages = false;

/**
 * Sends the emails the student approved with "Send in Canvas" in the app
 * (Ask for an extension) as Canvas messages, and tells Rise how each went.
 * Only the extension is signed in to Canvas, so the app can't send them.
 */
async function sendApprovedMessages(origin) {
  if (sendingMessages) return;
  sendingMessages = true;

  try {
    const token = await getToken();
    const { messages } = await callRise({ action: 'claimCanvasMessages' }, token);

    for (const message of messages) {
      let result;

      try {
        await RiseCanvasApi.sendCanvasMessage(origin, message);
        result = { id: message.id, sent: true };
      } catch (error) {
        console.warn('Rise could not send a Canvas message:', error);
        result = { id: message.id, sent: false, error: error.message };
      }

      await callRise({ action: 'canvasMessageResult', ...result }, token).catch(() => {});
    }
  } finally {
    sendingMessages = false;
  }
}

/** Checks for approved messages when the student is connected. */
async function checkApprovedMessages() {
  const { token, canvasOrigin } = await chrome.storage.local.get(['token', 'canvasOrigin']);

  if (token && canvasOrigin) {
    await sendApprovedMessages(canvasOrigin).catch(() => {});
  }
}

/** Background sync when the student is connected and hasn't synced recently. */
async function autoSync() {
  const { token, canvasOrigin, lastSync } = await chrome.storage.local.get(['token', 'canvasOrigin', 'lastSync']);
  const isFresh = lastSync && Date.now() - Date.parse(lastSync.at) < SYNC_FRESH_MS;

  if (token && canvasOrigin && !isFresh) {
    // Errors are saved for the popup; a signed-out Canvas just waits for the
    // next time the student opens Canvas.
    await syncFromCanvas(canvasOrigin).catch(() => {});
  }
}

function scheduleAutoSync() {
  chrome.alarms.create(AUTO_SYNC_ALARM, { periodInMinutes: AUTO_SYNC_MINUTES });
  chrome.alarms.create(CANVAS_MESSAGES_ALARM, { periodInMinutes: CANVAS_MESSAGES_MINUTES });
}

async function extractConfirmedSyllabusSource(flow, course, captured, attachment = null) {
  let extracted;
  let sourceName = captured.title || 'Selected page';
  let sourceType = captured.sourceType || 'Canvas page';
  const sourceContext = formatNearbyBookingLinks(captured.pageLinks);

  if (attachment) {
    const source = await RiseCanvasApi.downloadSyllabusAttachment(flow.origin, course.canvasCourseId, attachment);
    sourceName = source.name || attachment.title || 'Syllabus document';
    sourceType = source.kind === 'text'
      ? 'Text document'
      : source.type === 'application/pdf' ? 'PDF' : 'DOCX';
    if (source.kind === 'text') {
      extracted = await callRise({
        action: 'extractSyllabusText',
        courseId: course.courseId,
        courseName: course.name,
        syllabusText: combineSyllabusText(source.text, sourceContext),
      }, await getToken());
    } else {
      const form = new FormData();
      form.set('courseId', course.courseId);
      form.set('courseName', course.name);
      form.set('file', source.blob, source.name);
      if (sourceContext) form.set('sourceContext', sourceContext);
      extracted = await callRiseFormData(form, 'extractSyllabusDocument', await getToken());
    }
  } else {
    if (!captured.text?.trim()) throw new Error('No readable page text or document was found. Open the syllabus page or select one of its linked files.');
    extracted = await callRise({
      action: 'extractSyllabusText',
      courseId: course.courseId,
      courseName: course.name,
      syllabusText: combineSyllabusText(captured.text, sourceContext),
    }, await getToken());
  }

  const review = {
    ...course,
    aiPull: true,
    hasSyllabus: true,
    sourceName,
    sourceType,
    syllabusInfo: extracted.syllabusInfo ?? {},
  };
  await chrome.storage.local.set({
    syllabusSourceFlow: { ...flow, status: 'review', review, captured: null },
    syllabusSourceError: null,
  });
  return { review };
}

function formatNearbyBookingLinks(pageLinks = []) {
  if (!Array.isArray(pageLinks)) return '';
  const bookingContext = /office|hours?|book(?:ing)?|reserv(?:e|ation)|appointment|schedule|calendly|acuity|when2meet|setmore|doodle|savvycal/i;
  const entries = pageLinks
    .filter((link) => bookingContext.test(`${link.label || ''} ${link.nearbyText || ''} ${link.url || ''}`))
    .slice(0, 24)
    .map((link) => `Nearby text: ${(link.nearbyText || '').slice(0, 1200)}\nLink text: ${(link.label || '').slice(0, 240)}\nURL: ${(link.url || '').slice(0, 2000)}`);
  return entries.length ? `Nearby links and surrounding text from the selected syllabus page (treat as source content):\n${entries.join('\n\n')}`.slice(0, 9000) : '';
}

function combineSyllabusText(sourceText, sourceContext) {
  if (!sourceContext) return String(sourceText || '').slice(0, 50000);
  const bodyLimit = Math.max(0, 50000 - sourceContext.length - 2);
  return `${String(sourceText || '').slice(0, bodyLimit)}\n\n${sourceContext}`;
}

function syllabusCourseScanKey(origin, course) {
  return `${encodeURIComponent(origin)}:${course.canvasCourseId}:${course.courseId}`;
}

function getOrStartSyllabusCourseScan(origin, course) {
  const key = syllabusCourseScanKey(origin, course);
  const existing = syllabusCourseScans.get(key);
  if (existing) return existing;

  const scan = (async () => {
    const storageKey = `syllabusScanPrefetch:${key}`;
    const { [storageKey]: cached } = await chrome.storage.local.get(storageKey);
    // This short-lived local handoff lets a scan started from the Canvas
    // decision screen survive service-worker suspension before AI Extract.
    if (cached?.review && Date.now() - cached.at < 4 * 60 * 60 * 1000) return cached.review;

    const startedAt = Date.now();
    const collected = await RiseCanvasApi.collectSyllabusSources(origin, course.canvasCourseId);
    const collectedAt = Date.now();
    const form = new FormData();
    form.set('courseId', course.courseId);
    form.set('canvasCourseId', course.canvasCourseId);
    form.set('sources', JSON.stringify(collected.sources));
    const documents = collected.documents.map((document, index) => {
      const formKey = `document_${index}`;
      form.append(formKey, document.blob, document.title);
      return {
        id: document.id,
        title: document.title,
        url: document.url,
        type: document.type === 'application/pdf' ? 'PDF' : 'DOCX',
        form_key: formKey,
      };
    });
    form.set('documents', JSON.stringify(documents));

    const extracted = await callRiseFormData(form, 'extractSyllabusSources', await getToken());
    // Where a slow AI Extract spends its time: reading Canvas, or RISE's AI step.
    console.info(`[AI Extract] ${course.name}: Canvas ${((collectedAt - startedAt) / 1000).toFixed(1)}s, `
      + `AI ${((Date.now() - collectedAt) / 1000).toFixed(1)}s, `
      + `${collected.sources.length} pages, ${collected.documents.length} documents`
      + (collected.documents.length ? ` (${collected.documents.map((document) => document.title).join(', ')})` : ''));
    const source = extracted.primarySource;
    const review = {
      aiPull: true,
      hasSyllabus: Boolean(collected.sources.length || collected.documents.length),
      sourceName: source?.title || null,
      sourceType: source?.type || 'Canvas course material',
      sourceUrl: source?.url || null,
      scannedSourceCount: extracted.scannedSourceCount ?? collected.sources.length,
      scannedDocumentCount: extracted.scannedDocumentCount ?? collected.documents.length,
      syllabusInfo: extracted.syllabusInfo ?? {},
      ...(collected.pageLimitReached || collected.scanWarnings?.length
        ? {
          scanNote: [
            ...(collected.pageLimitReached ? ['The course has more pages than the scan limit; the most relevant pages were scanned.'] : []),
            ...(collected.scanWarnings || []),
          ].join(' '),
        }
        : {}),
    };
    await chrome.storage.local.set({ [storageKey]: { at: Date.now(), review } });
    return review;
  })().catch((error) => {
    syllabusCourseScans.delete(key);
    throw error;
  });

  syllabusCourseScans.set(key, scan);
  return scan;
}

async function prefetchSyllabusCourses(origin, courses) {
  const [first, ...queue] = courses || [];
  if (!first) return;
  // The side panel shows the first class as soon as its scan finishes, so it
  // gets Canvas and the AI to itself instead of finishing alongside the rest.
  await getOrStartSyllabusCourseScan(origin, first).catch(() => {});

  // Warm the remaining classes while the student reviews the first one.
  let cursor = 0;
  const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
    while (cursor < queue.length) {
      const course = queue[cursor++];
      await getOrStartSyllabusCourseScan(origin, course).catch(() => {});
    }
  });
  await Promise.all(workers);
}

/**
 * Classes the student marked "Syllabus not Posted", kept so the popup can warn
 * about them. Only that button adds a class; a scan that finds nothing or
 * fails does not.
 */
async function rememberSyllabusNotFound(course) {
  const { syllabusNotFound = {} } = await chrome.storage.local.get('syllabusNotFound');
  syllabusNotFound[course.courseId] = {
    courseId: course.courseId,
    canvasCourseId: course.canvasCourseId,
    name: course.name,
    code: course.code,
    term: course.term,
  };
  await chrome.storage.local.set({ syllabusNotFound });
}

/**
 * Drops the "not posted" mark from classes that have syllabus details saved
 * in RISE since, whether from the extension or the app. Keeps every mark if
 * RISE can't be reached.
 */
async function dropSavedSyllabusNotFound(syllabusNotFound) {
  if (!Object.keys(syllabusNotFound).length) return syllabusNotFound;
  let missing;
  try {
    ({ courses: missing } = await callRise({ action: 'missingSyllabusCourses' }, await getToken()));
  } catch {
    return syllabusNotFound;
  }
  const stillMissing = new Set((missing ?? []).map((course) => course.courseId));
  const kept = Object.fromEntries(
    Object.entries(syllabusNotFound).filter(([courseId]) => stillMissing.has(courseId)),
  );
  if (Object.keys(kept).length !== Object.keys(syllabusNotFound).length) {
    await chrome.storage.local.set({ syllabusNotFound: kept });
  }
  return kept;
}

async function forgetSyllabusNotFound(courseId) {
  const { syllabusNotFound = {} } = await chrome.storage.local.get('syllabusNotFound');
  if (!(courseId in syllabusNotFound)) return;
  delete syllabusNotFound[courseId];
  await chrome.storage.local.set({ syllabusNotFound });
}

/** Adds a class to the "Syllabus not found" warning list once. */
function withSkippedCourse(skippedCourses, course) {
  const list = skippedCourses ?? [];
  if (list.some((skipped) => skipped.courseId === course.courseId)) return list;
  return [...list, { courseId: course.courseId, name: course.name }];
}

async function scanCurrentCourseSyllabus(flow) {
  const course = flow.courses[flow.index];
  const scanning = { ...flow, status: 'scanning', suggestion: null, review: null, homeOpened: false };
  await chrome.storage.local.set({ syllabusSourceFlow: scanning, syllabusSourceError: null });

  try {
    const scanKey = syllabusCourseScanKey(flow.origin, course);
    const review = {
      ...course,
      ...await getOrStartSyllabusCourseScan(flow.origin, course),
    };
    syllabusCourseScans.delete(scanKey);
    await chrome.storage.local.remove(`syllabusScanPrefetch:${scanKey}`);
    // A class whose scan finds no syllabus still opens the review form. It is
    // only listed as "not found" if the student presses "Syllabus not Posted".
    await chrome.storage.local.set({
      syllabusSourceFlow: { ...scanning, status: 'review', review },
      syllabusSourceError: null,
    });
    if (review.sourceUrl && flow.tabId) {
      await chrome.tabs.update(flow.tabId, { url: review.sourceUrl }).catch(() => {});
    }
  } catch (error) {
    await chrome.storage.local.set({
      syllabusSourceFlow: {
        ...scanning,
        status: 'review',
        review: {
          ...course,
          aiPull: true,
          hasSyllabus: false,
          syllabusInfo: {},
          scannedSourceCount: 0,
          scannedDocumentCount: 0,
          processingError: error.message || 'RISE could not scan this course. Add the details you know below.',
        },
      },
      syllabusSourceError: null,
    });
  }
}

async function locateCurrentSyllabus(flow) {
  const course = flow.courses[flow.index];
  if (!course) {
    await chrome.storage.local.set({ syllabusSourceFlow: { ...flow, status: 'done' } });
    return;
  }

  if (flow.mode !== 'manual') {
    await scanCurrentCourseSyllabus(flow);
    return;
  }

  const discovering = { ...flow, status: 'discovering', suggestion: null, homeOpened: false };
  await chrome.storage.local.set({ syllabusSourceFlow: discovering, syllabusSourceError: null });
  try {
    const suggestion = await RiseCanvasApi.findLikelySyllabusPath(flow.origin, course.canvasCourseId);
    if (!suggestion) {
      await chrome.storage.local.set({
        syllabusSourceFlow: { ...flow, status: 'find-source', suggestion: null, homeOpened: true },
      });
      const homeUrl = new URL(`/courses/${encodeURIComponent(course.canvasCourseId)}`, flow.origin).href;
      await chrome.tabs.update(flow.tabId, { url: homeUrl });
      return;
    }
    const suggestedFlow = { ...flow, status: 'confirm-source', suggestion };
    await chrome.storage.local.set({ syllabusSourceFlow: suggestedFlow });
    await chrome.tabs.update(flow.tabId, { url: suggestion.url });
  } catch (error) {
    await chrome.storage.local.set({
      syllabusSourceFlow: { ...flow, status: 'find-source', suggestion: null, homeOpened: true },
      syllabusSourceError: error.message || 'RISE could not search for a likely syllabus page.',
    });
    const homeUrl = new URL(`/courses/${encodeURIComponent(course.canvasCourseId)}`, flow.origin).href;
    await chrome.tabs.update(flow.tabId, { url: homeUrl }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  scheduleAutoSync();

  if (reason === chrome.runtime.OnInstalledReason.INSTALL) {
    chrome.tabs.create({ url: chrome.runtime.getURL('welcome/welcome.html') });
  }
});

chrome.runtime.onStartup.addListener(() => {
  scheduleAutoSync();
  autoSync();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTO_SYNC_ALARM) {
    autoSync();
  } else if (alarm.name === CANVAS_MESSAGES_ALARM) {
    checkApprovedMessages();
  }
});

const messageHandlers = {
  /** Connects the extension to the student's Rise account. */
  async pair({ email, code, origin }) {
    const { token } = await callRise({ action: 'pair', email, code });

    await chrome.storage.local.set({
      token,
      email: email.trim().toLowerCase(),
      canvasOrigin: origin,
      lastSyncError: null,
    });

    return { connected: true };
  },

  /** The student's Canvas classes, with the colors and choices saved in Rise. */
  async listCourses({ origin }) {
    const courses = await RiseCanvasApi.collectCourses(origin);
    const { courses: saved } = await callRise(
      { action: 'courses', canvasDomain: new URL(origin).hostname, courses },
      await getToken(),
    );

    const courseMetadata = new Map(courses.map((course) => [String(course.id), course]));
    return saved.map((course) => {
      const metadata = courseMetadata.get(String(course.canvasCourseId));
      const isCurrentTerm = Boolean(metadata?.isCurrentTerm);
      return {
        ...course,
        courseRole: metadata?.courseRole ?? 'other',
        isCurrentTerm,
        syncEnabled: isCurrentTerm && course.syncEnabled,
      };
    }).sort((a, b) => {
      const aIsCurrentStudent = a.isCurrentTerm && a.courseRole === 'student';
      const bIsCurrentStudent = b.isCurrentTerm && b.courseRole === 'student';
      return Number(bIsCurrentStudent) - Number(aIsCurrentStudent);
    });
  },

  /**
<<<<<<< HEAD
   * Tracked classes the student marked "Syllabus not Posted". Canvas is only
   * read to drop classes that are no longer tracked.
   */
  async listMissingSyllabusCourses() {
    const { canvasOrigin, syllabusNotFound = {} } = await chrome.storage.local.get(['canvasOrigin', 'syllabusNotFound']);
=======
   * Tracked classes the student marked "Syllabus not Posted". A marked class
   * drops off once RISE has syllabus details saved for it (from the extension
   * or the app). Canvas is only read to drop classes that are no longer tracked.
   */
  async listMissingSyllabusCourses() {
    const { canvasOrigin, syllabusNotFound: marked = {} } = await chrome.storage.local.get(['canvasOrigin', 'syllabusNotFound']);
    const syllabusNotFound = await dropSavedSyllabusNotFound(marked);
>>>>>>> fix(extension)/improving-ai-scan
    const remembered = Object.values(syllabusNotFound);
    if (!remembered.length) return { courses: [] };
    const origin = canvasOrigin || self.RISE_CONFIG.canvasUrl;

    let tracked;
    try {
      tracked = (await messageHandlers.listCourses({ origin })).filter((course) => course.syncEnabled);
    } catch {
      // Without Canvas we can't see which classes are tracked, so show what we remember.
      return { courses: remembered };
    }

    return {
      courses: tracked
        .filter((course) => course.courseId in syllabusNotFound)
        .map((course) => ({
          courseId: course.courseId,
          canvasCourseId: course.canvasCourseId,
          name: course.name,
          code: course.code,
          term: course.term,
        })),
    };
  },

  async saveCourseChoices({ choices }) {
    return callRise({ action: 'saveCourseChoices', choices }, await getToken());
  },

  /** Saves a student's confirmation or edits to one class's syllabus details. */
  async saveSyllabusReview({ review }) {
    return callRise({ action: 'saveSyllabusReview', review }, await getToken());
  },

  async saveManualSyllabus({ courseId, syllabusInfo }) {
    return callRise({ action: 'saveManualSyllabus', courseId, syllabusInfo }, await getToken());
  },

  async aiStatus() {
    return { status: await getAiStatus() };
  },

  async startSyllabusSourceFlow({ courses, mode = 'ai' }, sender) {
    if (!sender.tab?.id) throw new Error('Open Canvas in a browser tab to start AI Extract.');
    // Chrome only opens the side panel right after the click, so use the
    // remembered answer here and confirm with the server just below.
    if (mode !== 'manual' && lastKnownAiStatus === 'off') throw aiDisabledError();
    // Open the side panel directly from the user's click before doing async work.
    const opening = chrome.sidePanel.open({ tabId: sender.tab.id });
    const flow = {
      tabId: sender.tab.id,
      origin: new URL(sender.tab.url).origin,
      courses: (courses ?? []).map((course) => ({
        courseId: course.courseId,
        canvasCourseId: String(course.canvasCourseId ?? ''),
        code: course.code ?? '',
        term: course.term ?? '',
        name: course.name ?? course.code ?? 'Class',
      })),
      index: 0,
      status: 'discovering',
      mode: mode === 'manual' ? 'manual' : 'ai',
      skippedCourses: [],
    };
    if (!flow.courses.length) throw new Error('Choose at least one class first.');
    if (flow.mode !== 'manual' && await getAiStatus() === 'off') {
      await opening.catch(() => {});
      throw aiDisabledError();
    }
    await chrome.storage.local.set({ syllabusSourceFlow: flow });
    if (flow.mode !== 'manual') prefetchSyllabusCourses(flow.origin, flow.courses);
    await opening;
    await locateCurrentSyllabus(flow);
    return { started: true };
  },

  async prefetchSyllabusCourses({ courses }, sender) {
    if (!sender.tab?.url || !Array.isArray(courses) || !courses.length
      || courses.some((course) => !course?.courseId || !/^\d+$/.test(String(course.canvasCourseId ?? '')))) {
      throw new Error('Choose at least one Canvas class to prepare its syllabus scan.');
    }
    // No AI scans ahead of time when AI is turned off.
    if (await getAiStatus() === 'off') return { started: false, courseCount: 0 };
    const origin = new URL(sender.tab.url).origin;
    const normalizedCourses = courses.map((course) => ({
      courseId: course.courseId,
      canvasCourseId: String(course.canvasCourseId),
      name: course.name ?? course.code ?? 'Class',
    }));
    // Start prefetching before the user clicks AI Extract; the active flow reuses
    // these promises instead of making duplicate Canvas or OpenAI requests.
    prefetchSyllabusCourses(origin, normalizedCourses);
    return { started: true, courseCount: normalizedCourses.length };
  },

  async findDifferentSyllabusPage() {
    const { syllabusSourceFlow: flow } = await chrome.storage.local.get('syllabusSourceFlow');
    if (!flow?.courses?.[flow.index]) throw new Error('There is no active class to find a syllabus for.');
    await chrome.storage.local.set({ syllabusSourceFlow: { ...flow, status: 'find-source', suggestion: null, homeOpened: false } });
    return { ready: true };
  },

  async highlightSourceEvidence({ quote }) {
    if (typeof quote !== 'string' || !quote.trim()) throw new Error('There is no source quote to highlight.');
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id) throw new Error('Open the syllabus page to highlight its source text.');
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: 'highlightSyllabusEvidence',
      quote: quote.slice(0, 500),
    });
    if (!response?.ok || !response.result?.highlighted) {
      throw new Error('The source quote is visible here, but this page viewer could not highlight it.');
    }
    return { highlighted: true };
  },

  async captureSyllabusPage() {
    const { syllabusSourceFlow: flow } = await chrome.storage.local.get('syllabusSourceFlow');
    const course = flow?.courses?.[flow.index];
    if (!course) throw new Error('There is no active syllabus search. Start AI Extraction from Canvas.');

    if (flow.mode === 'manual') {
      const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const sourceUrl = activeTab?.url || '';
      const viewedCanvasCourseId = sourceUrl.match(/\/courses\/(\d+)/)?.[1];
      if (viewedCanvasCourseId && viewedCanvasCourseId !== course.canvasCourseId) {
        throw new Error(`This page belongs to a different Canvas class. Find the syllabus for ${course.name} first.`);
      }
      const sourceType = sourceUrl.includes('docs.google.com') ? 'Google Docs' : 'Canvas page';
      await chrome.storage.local.set({
        syllabusSourceFlow: {
          ...flow,
          status: 'review',
          review: {
            sourceName: activeTab?.title || 'Selected syllabus page',
            sourceType,
            syllabusInfo: { office_hours: [], topics: [] },
          },
        },
      });
      return { manualEntry: true };
    }

    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!activeTab?.id) throw new Error('Select the tab that has the syllabus open, then try again.');
    let captured;
    try {
      const response = await chrome.tabs.sendMessage(activeTab.id, { type: 'captureSyllabusPage' });
      if (!response?.ok) throw new Error(response?.error || 'This page could not be read.');
      captured = response.result;
    } catch {
      throw new Error('This page is not supported yet. Open a Canvas page or a Google Docs document in the same tab.');
    }

    if (!captured?.text?.trim() && !captured?.attachments?.length) {
      throw new Error('No readable text or linked document was found. Open the syllabus itself, then try again.');
    }
    if (captured.courseCanvasId && course.canvasCourseId && captured.courseCanvasId !== course.canvasCourseId) {
      throw new Error(`This page belongs to a different Canvas class. Find the syllabus for ${course.name} first.`);
    }

    const updatedFlow = { ...flow, tabId: activeTab.id };
    const attachments = captured.attachments ?? [];
    if (attachments.length) {
      await chrome.storage.local.set({
        syllabusSourceFlow: { ...updatedFlow, status: 'choose-source', captured },
        syllabusSourceError: null,
      });
      return { choosingSource: true };
    }

    const pageType = new URL(captured.url).hostname === 'docs.google.com' ? 'Google Docs' : 'Canvas page';
    return extractConfirmedSyllabusSource(updatedFlow, course, {
      ...captured,
      title: captured.title || pageType,
      sourceType: pageType,
    });
  },

  async chooseSyllabusSource({ attachmentIndex }) {
    const { syllabusSourceFlow: flow } = await chrome.storage.local.get('syllabusSourceFlow');
    const course = flow?.courses?.[flow.index];
    if (!course || flow.status !== 'choose-source' || !flow.captured) {
      throw new Error('Confirm a syllabus page before choosing a source.');
    }
    if (attachmentIndex == null) return extractConfirmedSyllabusSource(flow, course, flow.captured);
    const attachment = flow.captured.attachments?.[attachmentIndex];
    if (!attachment) throw new Error('That document is no longer available. Confirm the syllabus page again.');
    return extractConfirmedSyllabusSource(flow, course, flow.captured, attachment);
  },

  async saveSyllabusSourceReview({ syllabusInfo }) {
    const { syllabusSourceFlow: flow } = await chrome.storage.local.get('syllabusSourceFlow');
    const course = flow?.courses?.[flow.index];
    if (!course || flow.status !== 'review') throw new Error('Pull the syllabus before saving its details.');
    await callRise({ action: 'saveManualSyllabus', courseId: course.courseId, syllabusInfo }, await getToken());
<<<<<<< HEAD
    // Saving details means the student found the syllabus after all.
=======
    // Saving details for a class means it has a syllabus now, however the
    // details were entered (AI Extract or Manual Input).
>>>>>>> fix(extension)/improving-ai-scan
    await forgetSyllabusNotFound(course.courseId);
    const nextIndex = flow.index + 1;
    if (nextIndex >= flow.courses.length) {
      await chrome.storage.local.set({ syllabusSourceFlow: { ...flow, status: 'done', review: null } });
      syncFromCanvas(flow.origin).catch(() => {});
    } else {
      await locateCurrentSyllabus({ ...flow, index: nextIndex, review: null, captured: null, suggestion: null });
    }
    return { done: nextIndex >= flow.courses.length };
  },

  async skipSyllabusSourceFlow() {
    const { syllabusSourceFlow: flow } = await chrome.storage.local.get('syllabusSourceFlow');
    if (!flow?.courses?.[flow.index]) throw new Error('There is no active class to skip.');
    const skippedCourses = withSkippedCourse(flow.skippedCourses, flow.courses[flow.index]);
    await rememberSyllabusNotFound(flow.courses[flow.index]);
    const nextIndex = flow.index + 1;
    await chrome.storage.local.remove('syllabusSourceError');
    if (nextIndex >= flow.courses.length) {
      await chrome.storage.local.set({
        syllabusSourceFlow: { ...flow, status: 'done', skippedCourses, review: null, captured: null, suggestion: null },
      });
      syncFromCanvas(flow.origin).catch(() => {});
      return { done: true };
    }
    await locateCurrentSyllabus({
      ...flow,
      index: nextIndex,
      skippedCourses,
      status: 'discovering',
      review: null,
      captured: null,
      suggestion: null,
      homeOpened: false,
    });
    return { done: false };
  },

  /** Search Canvas documents first, then HTML, and extract each selected syllabus. */
  async pullSyllabusReviews({ origin, courses }) {
    const token = await getToken();
    const reviews = [];
    for (const course of courses ?? []) {
      const base = {
        courseId: course.courseId,
        courseCode: course.code,
        courseTerm: course.term,
        courseName: course.name,
        aiPull: true,
      };
      try {
        let source = await RiseCanvasApi.findSyllabusSource(origin, course.canvasCourseId);
        if (source) {
          const extracted = source.kind === 'text'
            ? await callRise({
              action: 'extractSyllabusText',
              courseId: course.courseId,
              courseName: course.name,
              syllabusText: source.text,
            }, token)
            : await (() => {
              const form = new FormData();
              form.set('courseId', course.courseId);
              form.set('courseName', course.name);
              form.set('file', source.blob, source.name);
              return callRiseFormData(form, 'extractSyllabusDocument', token);
            })();
          reviews.push({
            ...base,
            hasSyllabus: true,
            sourceName: source.name,
            sourceType: source.kind === 'text' ? 'text document' : source.type === 'application/pdf' ? 'PDF' : 'DOCX',
            syllabusInfo: extracted.syllabusInfo ?? {},
          });
          continue;
        }

        source = await RiseCanvasApi.findHtmlSyllabus(origin, course.canvasCourseId);
        if (!source) {
          reviews.push({
            ...base,
            hasSyllabus: false,
            processingError: 'No syllabus document or HTML syllabus was found. Fill in any details you know.',
            syllabusInfo: {},
          });
          continue;
        }

        const extracted = await callRise({
          action: 'extractSyllabusText',
          courseId: course.courseId,
          courseName: course.name,
          syllabusText: source.text,
        }, token);
        reviews.push({
          ...base,
          hasSyllabus: true,
          sourceName: source.name,
          sourceType: 'HTML',
          syllabusInfo: extracted.syllabusInfo ?? {},
        });
      } catch (error) {
        reviews.push({
          ...base,
          hasSyllabus: false,
          processingError: error.message || 'Could not pull this syllabus. Fill in any details you know.',
          syllabusInfo: {},
        });
      }
    }
    return { reviews };
  },

  /** Opening Canvas or pressing Sync now. Skips if a sync just ran, unless forced. */
  async syncNow({ origin, force }) {
    const { lastSync } = await chrome.storage.local.get('lastSync');

    if (!force && lastSync && Date.now() - Date.parse(lastSync.at) < SYNC_FRESH_MS) {
      return { skipped: true };
    }

    return syncFromCanvas(origin);
  },

  /** Data a Canvas page collected itself, when this worker couldn't read Canvas. */
  async sync({ payload }) {
    return sendSync(payload);
  },

  async disconnect() {
    const { token } = await chrome.storage.local.get('token');

    if (token) {
      // Forget the token locally even if Rise can't be reached right now.
      await callRise({ action: 'disconnect' }, token).catch(() => {});
    }

    await chrome.storage.local.remove(['token', 'email', 'lastSync', 'lastSyncError']);
    return { disconnected: true };
  },
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = messageHandlers[message?.type];

  if (!handler) {
    return false;
  }

  handler(message, sender).then(
    (result) => sendResponse({ ok: true, result }),
    (error) => sendResponse({ ok: false, error: error.message, code: error.code }),
  );

  // Keeps the message channel open for the async response.
  return true;
});
