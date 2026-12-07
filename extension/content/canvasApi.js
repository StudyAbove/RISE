// Reads the student's courses and assignments from the Canvas API using the
// Canvas session they're already signed in with. Based on Mo's original
// "Scan this course" code.
//
// Runs on Canvas pages and in the background service worker, so it avoids
// page-only APIs like DOMParser and location.

/* exported RiseCanvasApi */
const RiseCanvasApi = (() => {
  // Canvas pages results; stop well before anything unreasonable.
  const MAX_PAGES = 50;
  const MAX_DESCRIPTION_LENGTH = 5000;
  const MAX_SYLLABUS_LENGTH = 50000;
  const MAX_SYLLABUS_FILE_BYTES = 8 * 1024 * 1024;
  const MAX_SYLLABUS_MODULE_ITEM_COUNT = 6;
  const MAX_SYLLABUS_DOCUMENT_COUNT = 3;
  const MAX_SYLLABUS_PAGE_TEXT = 3000;
  const MAX_SYLLABUS_DOCUMENT_BYTES = 8 * 1024 * 1024;
  // Text on Canvas's Syllabus page at least this long is treated as the syllabus.
  const SYLLABUS_TAB_MIN_TEXT = 1000;
  const COURSE_INFO_FILE_NAME = /syllabus|course.?info|overview|grading|assessment|office.?hours|late.?work|attendance|class.?polic|schedule|instructor|professor|contact/i;

  // Files attached to an assignment's description that Rise reads (#200).
  const MAX_ASSIGNMENT_FILES = 3;
  const ASSIGNMENT_FILE_TYPES = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'docx', 'pptx'];

  /** Thrown when Canvas has no signed-in session to read with. */
  class CanvasSignedOutError extends Error {
    constructor() {
      super('Sign in to Canvas, then try again.');
      this.code = 'canvas_signed_out';
    }
  }

  async function getPaged(origin, path, maxPages = MAX_PAGES) {
    const items = [];
    let url = new URL(path, origin).href;

    for (let page = 0; url && page < Math.min(maxPages, MAX_PAGES); page++) {
      if (new URL(url).origin !== origin) {
        throw new Error('Canvas returned a link outside this Canvas site.');
      }

      const response = await fetch(url, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (response.status === 401) {
        throw new CanvasSignedOutError();
      }

      if (!response.ok) {
        throw new Error(`Canvas request failed (${response.status}).`);
      }

      const data = await response.json().catch(() => null);

      // A signed-out session can get the HTML login page instead of JSON.
      if (!Array.isArray(data)) {
        throw new CanvasSignedOutError();
      }

      items.push(...data);

      const next = (response.headers.get('Link') || '').match(/<([^>]+)>;\s*rel="next"/);
      url = next ? new URL(next[1], origin).href : '';
    }

    return items;
  }

  /** Lists only page summaries and stops as soon as a syllabus-titled page appears. */
  async function findCanvasSyllabusPage(origin, coursePath, maxPages = 5) {
    let url = new URL(`${coursePath}/pages?per_page=100`, origin).href;
    for (let page = 0; url && page < maxPages; page++) {
      if (new URL(url).origin !== origin) throw new Error('Canvas returned a page link outside this Canvas site.');
      const response = await fetch(url, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (response.status === 401) throw new CanvasSignedOutError();
      if (!response.ok) throw new Error(`Canvas request failed (${response.status}).`);
      const data = await response.json().catch(() => null);
      if (!Array.isArray(data)) throw new CanvasSignedOutError();
      const candidates = data
        .filter((candidate) => candidate?.url && /syllabus/i.test(`${candidate.title || ''} ${candidate.url || ''}`))
        .sort((a, b) => Number(/^syllabus$/i.test(b.title || '')) - Number(/^syllabus$/i.test(a.title || '')));
      if (candidates.length) return candidates[0];
      const next = (response.headers.get('Link') || '').match(/<([^>]+)>;\s*rel="next"/);
      url = next ? new URL(next[1], origin).href : '';
    }
    return null;
  }

  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

  /** Assignment descriptions are HTML; Rise only needs the text. */
  function htmlToText(html, maxLength = MAX_DESCRIPTION_LENGTH) {
    if (!html) {
      return '';
    }

    return html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&(#\d+|[a-z]+);/gi, (entity, name) =>
        name.startsWith('#') ? String.fromCharCode(Number(name.slice(1))) : (ENTITIES[name.toLowerCase()] ?? entity),
      )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLength);
  }

  async function getCanvasObject(origin, path, label) {
    const url = new URL(path, origin);
    if (url.origin !== origin) throw new Error(`Canvas returned a ${label} outside this Canvas site.`);
    const response = await fetch(url.href, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (response.status === 401) throw new CanvasSignedOutError();
    if (!response.ok) throw new Error(`Canvas could not read ${label} (HTTP ${response.status}).`);
    return response.json();
  }

  /**
   * A download link for a Canvas file that works without cookies. A link with
   * no access key (verifier) only works with the Canvas session, and from the
   * extension Canvas sends it to the school's sign-in page instead, which
   * Chrome reports as a CORS error. For those, ask the API for a signed link;
   * if the student can't open the file, Canvas says so instead of redirecting.
   */
  async function canvasFileDownloadUrl(origin, file, urlValue) {
    const url = new URL(urlValue, origin);
    if (url.searchParams.has('verifier') || url.origin !== origin || file?.id == null) return url;
    // Canvas answers 401 for a file this student can't open; that is about the
    // file, not a signed-out session, so it mustn't stop a whole scan.
    const { public_url: publicUrl } = await getCanvasObject(
      origin,
      `/api/v1/files/${encodeURIComponent(file.id)}/public_url`,
      'file download link',
    ).catch((error) => {
      throw error instanceof CanvasSignedOutError
        ? new Error('Canvas would not share this file with your account.')
        : error;
    });
    if (!publicUrl) throw new Error('Canvas did not provide a download link for this file.');
    return new URL(publicUrl, origin);
  }

  function syllabusFileName(file) {
    return String(file.display_name || file.filename || file.name || '');
  }

  function syllabusFileExtension(file) {
    const names = [file.display_name, file.filename, file.name].filter((name) => typeof name === 'string');
    for (const name of names) {
      const extension = name.toLowerCase().split('.').pop();
      if (['pdf', 'docx', 'txt'].includes(extension)) return extension;
    }
    return names.length ? names[0].toLowerCase().split('.').pop() : '';
  }

  function supportedSyllabusFile(file, nameHint = '') {
    const name = syllabusFileName(file).toLowerCase();
    return (/syllabus/i.test(name) || /syllabus/i.test(nameHint)) && supportedCourseInfoFile(file);
  }

  function supportedCourseInfoFile(file) {
    return ['pdf', 'docx', 'txt'].includes(syllabusFileExtension(file));
  }

  async function downloadSyllabusFile(origin, file) {
    const extension = syllabusFileExtension(file);
    const displayName = syllabusFileName(file) || `syllabus-${file.id}`;
    const fileName = displayName.toLowerCase().endsWith(`.${extension}`) ? displayName : `${displayName}.${extension}`;
    const urlValue = file.url || file.download_url;
    if (!urlValue) throw new Error('Canvas did not provide a syllabus download link.');
    const url = await canvasFileDownloadUrl(origin, file, urlValue);
    if (url.protocol !== 'https:') throw new Error('Canvas returned an insecure syllabus link.');
    const response = await fetch(url.href, {
      credentials: url.origin === origin ? 'include' : 'omit',
    });
    if (!response.ok) throw new Error(`Canvas could not download the syllabus (HTTP ${response.status}).`);
    const blob = await response.blob();
    if (!blob.size) throw new Error('The syllabus document is empty.');
    if (blob.size > MAX_SYLLABUS_FILE_BYTES) throw new Error('Syllabus documents must be 8 MB or smaller.');

    if (extension === 'txt') {
      const text = (await blob.text()).slice(0, MAX_SYLLABUS_LENGTH);
      if (!text.trim()) throw new Error('The syllabus text document is empty.');
      return { kind: 'text', name: fileName, text };
    }

    const type = extension === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    // Canvas sometimes labels downloads as application/octet-stream; normalize
    // the upload MIME type so the Edge Function and OpenAI recognize the file.
    return { kind: 'document', name: fileName, type, blob: new Blob([blob], { type }) };
  }

  function htmlToTextWithLinks(html, maxLength, baseUrl) {
    const htmlWithInlineLinks = String(html || '').replace(
      /<a\b([^>]*)>([\s\S]*?)<\/a>/gi,
      (anchor, attributes, innerHtml) => {
        const href = attributes.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
        if (!href) return innerHtml;
        try {
          const target = new URL(href.replace(/&amp;/gi, '&'), baseUrl);
          if (!['http:', 'https:'].includes(target.protocol)) return innerHtml;
          const label = htmlToText(innerHtml, 200);
          return `${label || 'Link'} (${target.href})`;
        } catch {
          return innerHtml;
        }
      },
    );
    return htmlToText(htmlWithInlineLinks, maxLength);
  }

  /** Collects syllabus material only from the selected Canvas course. */
  async function collectSyllabusSources(origin, courseId) {
    const coursePath = `/api/v1/courses/${encodeURIComponent(courseId)}`;
    const sources = [];
    const documents = [];
    const scanWarnings = [];
    const linkedRelevantFileIds = new Set();
    const syllabusPageSyllabusFileIds = new Set();
    const syllabusNamedFileIds = new Set();
    // Files linked from Canvas's own Syllabus page (the course syllabus field).
    const syllabusTabFileIds = new Set();
    const addCanvasFileLinks = (html, syllabusPage = false, linkedFrom = null) => {
      for (const anchor of String(html || '').matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
        const linkDetails = `${anchor[1]} ${anchor[2]}`;
        const fileId = linkDetails.match(/\/files\/(\d+)/)?.[1];
        if (fileId) {
          linkedRelevantFileIds.add(fileId);
          linkedFrom?.add(fileId);
          if (syllabusPage && /syllabus/i.test(linkDetails)) syllabusPageSyllabusFileIds.add(fileId);
        }
      }
    };

    // These five independent, narrowly scoped Canvas lookups run together so
    // the scan waits for the slowest request instead of adding their times.
    const readOptional = async (request, warning) => {
      try {
        return await request;
      } catch (error) {
        if (error instanceof CanvasSignedOutError) throw error;
        if (warning) scanWarnings.push(warning);
        return null;
      }
    };
    const [course, frontPage, syllabusPage, modules, syllabusFiles] = await Promise.all([
      readOptional(getCanvasObject(origin, `${coursePath}?include[]=syllabus_body`, 'course syllabus')),
      readOptional(getCanvasObject(origin, `${coursePath}/front_page`, 'course home page'), 'The Canvas course homepage could not be read.'),
      // Match the manual finder: Canvas search_term can omit pages/files whose
      // title looks like a syllabus to a person, so list summaries once and
      // filter locally without fetching unrelated page bodies.
      readOptional(findCanvasSyllabusPage(origin, coursePath), 'The Canvas syllabus page could not be read.'),
      // Include module item titles in this one-level listing. We only fetch
      // the body of a page when that item's own title includes “Syllabus”.
      readOptional(getPaged(origin, `${coursePath}/modules?include[]=items&per_page=100`, 1), 'The Canvas Syllabus module could not be read.'),
      readOptional(getPaged(origin, `${coursePath}/files?per_page=100`, 1), 'Canvas syllabus files could not be listed.'),
    ]);
    const syllabusModuleItems = (modules || []).flatMap((module) =>
      (Array.isArray(module.items) ? module.items : [])
        .filter((item) =>
          (item?.type === 'Page' && item.page_url && /syllabus/i.test(item.title || ''))
          || (item?.type === 'File' && item.content_id != null && /syllabus/i.test(item.title || '')),
        )
        .map((item) => ({ ...item, syllabusModuleName: module.name || 'Syllabus module' })),
    );
    // Start these detail reads together as well; each is independent after the
    // targeted page and module listings have returned.
    const syllabusPageDetailPromise = syllabusPage
      ? readOptional(getCanvasObject(
        origin,
        `${coursePath}/pages/${encodeURIComponent(syllabusPage.url)}`,
        'Canvas syllabus page',
      ))
      : Promise.resolve(null);

    let syllabusTabText = '';
    if (course) {
      addCanvasFileLinks(course.syllabus_body, false, syllabusTabFileIds);
<<<<<<< HEAD
=======
      // A document can also be embedded as a preview (iframe or a
      // data-api-endpoint) rather than linked, so take every file reference.
      for (const reference of String(course.syllabus_body || '').matchAll(/\/files\/(\d+)/g)) {
        syllabusTabFileIds.add(reference[1]);
        linkedRelevantFileIds.add(reference[1]);
      }
>>>>>>> fix(extension)/improving-ai-scan
      const text = htmlToTextWithLinks(course.syllabus_body || '', MAX_SYLLABUS_LENGTH, origin);
      syllabusTabText = text.trim();
      if (text.trim()) {
        sources.push({
          id: 'course-syllabus',
          title: 'Course syllabus',
          url: new URL(`/courses/${encodeURIComponent(courseId)}/assignments/syllabus`, origin).href,
          type: 'Canvas course syllabus',
          text,
        });
      }
    }

    // Canvas's course front page is a common syllabus location, even when
    // instructors use a custom course homepage instead of the syllabus field.
    if (frontPage) {
      addCanvasFileLinks(frontPage.body);
      const text = htmlToTextWithLinks(frontPage.body || '', MAX_SYLLABUS_PAGE_TEXT, origin);
      if (text.trim()) {
        sources.push({
          id: 'course-front-page',
          title: frontPage.title || 'Course home page',
          url: new URL(`/courses/${encodeURIComponent(courseId)}/pages/front_page`, origin).href,
          type: 'Canvas course homepage',
          text,
        });
      }
    }

    /*
     * When Canvas's Syllabus page has the syllabus (a linked document, or
     * enough text to be one), it wins. Other syllabus-titled pages can be
     * hidden from students or left over from an earlier term, so skip them
     * and the files they link.
     */
    const syllabusTabIsAuthoritative = syllabusTabFileIds.size > 0
      || syllabusTabText.length >= SYLLABUS_TAB_MIN_TEXT;

    // Search only syllabus-titled pages instead of retrieving every course page.
    try {
      if (syllabusPage && !syllabusTabIsAuthoritative) {
        const detail = await syllabusPageDetailPromise;
        if (!detail) throw new Error('Canvas syllabus page detail was unavailable.');
        // Track syllabus-named attachments from this page so they rank first.
        addCanvasFileLinks(detail.body, true);
        const text = htmlToTextWithLinks(detail.body || '', MAX_SYLLABUS_LENGTH, origin);
        if (text.trim()) {
          sources.push({
            id: `syllabus-page-${String(syllabusPage.url).slice(0, 140)}`,
            title: detail.title || syllabusPage.title || 'Syllabus page',
            url: new URL(`/courses/${encodeURIComponent(courseId)}/pages/${encodeURIComponent(syllabusPage.url)}`, origin).href,
            type: 'Canvas syllabus page',
            text,
          });
        }
      }
    } catch (error) {
      if (error instanceof CanvasSignedOutError) throw error;
      scanWarnings.push('The Canvas syllabus page could not be read.');
    }

    // The module listing is a one-level breadth lookup. Follow only item pages
    // whose own titles contain “Syllabus”, including pages in other modules.
    try {
      const matchingItems = syllabusModuleItems.slice(0, MAX_SYLLABUS_MODULE_ITEM_COUNT);
      if (syllabusModuleItems.length > matchingItems.length) {
        scanWarnings.push(`Only the first ${MAX_SYLLABUS_MODULE_ITEM_COUNT} module items titled Syllabus were scanned.`);
      }
      const modulePages = matchingItems.filter((item) => item.type === 'Page');
      matchingItems.filter((item) => item.type === 'File').forEach((item) => {
        const fileId = String(item.content_id);
        linkedRelevantFileIds.add(fileId);
        syllabusNamedFileIds.add(fileId);
      });

      let pageCursor = 0;
      const modulePageSources = new Array(modulePages.length);
      const pageWorkers = Array.from({ length: Math.min(4, modulePages.length) }, async () => {
        while (pageCursor < modulePages.length) {
          const index = pageCursor++;
          const item = modulePages[index];
          try {
            const detail = await getCanvasObject(
              origin,
              `${coursePath}/pages/${encodeURIComponent(item.page_url)}`,
              'syllabus module page',
            );
            addCanvasFileLinks(detail.body);
            const text = htmlToTextWithLinks(detail.body || '', MAX_SYLLABUS_PAGE_TEXT, origin);
            if (text.trim()) {
              modulePageSources[index] = {
                id: `module-page-${String(item.page_url).slice(0, 140)}`,
                title: `${item.syllabusModuleName}: ${detail.title || item.title || 'Course page'}`,
                url: new URL(`/courses/${encodeURIComponent(courseId)}/pages/${encodeURIComponent(item.page_url)}`, origin).href,
                type: 'Canvas page',
                text,
              };
            }
          } catch (error) {
            if (error instanceof CanvasSignedOutError) throw error;
            // One unavailable module item should not block the rest of the scan.
          }
        }
      });
      await Promise.all(pageWorkers);
      sources.push(...modulePageSources.filter(Boolean));
    } catch (error) {
      if (error instanceof CanvasSignedOutError) throw error;
      scanWarnings.push('Canvas module items could not be read.');
    }

    const filesById = new Map();
    for (const file of syllabusFiles || []) {
      if (file?.id != null) filesById.set(String(file.id), file);
    }
    // Files from the Syllabus page are looked up first so other syllabus
    // files can't use up the lookups when Canvas hides the Files list.
    const missingFileIds = [...new Set([
      ...syllabusTabFileIds,
      ...syllabusNamedFileIds,
      ...syllabusPageSyllabusFileIds,
      ...linkedRelevantFileIds,
    ])].filter((id) => !filesById.has(id)).slice(0, 3 + Math.min(syllabusTabFileIds.size, 5));
    // Look files up by ID alone: the Syllabus page can link a file the
    // instructor keeps in another course, which this course's files can't find.
    const linkedFileResults = await Promise.all(missingFileIds.map((fileId) =>
      readOptional(getCanvasObject(origin, `/api/v1/files/${encodeURIComponent(fileId)}`, 'syllabus-linked file')),
    ));
    for (const file of linkedFileResults) {
      if (file?.id != null) filesById.set(String(file.id), file);
    }
    /*
     * Only documents explicitly linked from the selected course's targeted
     * syllabus sources or named like course information are candidates. This
     * avoids downloading unrelated PDFs throughout the course.
     */
    const courseInfoFiles = [...filesById.values()]
      .filter((file) => supportedCourseInfoFile(file)
        && (linkedRelevantFileIds.has(String(file.id)) || COURSE_INFO_FILE_NAME.test(syllabusFileName(file))))
      // A syllabus-named file nothing links to can be hidden or out of date;
      // leave it out when the Syllabus page already has the syllabus.
      .filter((file) => !syllabusTabIsAuthoritative
        || linkedRelevantFileIds.has(String(file.id))
        || !/syllabus/i.test(syllabusFileName(file)))
      .sort((a, b) => Number(syllabusTabFileIds.has(String(b.id))) - Number(syllabusTabFileIds.has(String(a.id)))
        || Number(syllabusNamedFileIds.has(String(b.id)) || syllabusPageSyllabusFileIds.has(String(b.id)))
          - Number(syllabusNamedFileIds.has(String(a.id)) || syllabusPageSyllabusFileIds.has(String(a.id)))
        || Number(syllabusNamedFileIds.has(String(b.id)) || syllabusPageSyllabusFileIds.has(String(b.id)) || /syllabus/i.test(syllabusFileName(b)))
          - Number(syllabusNamedFileIds.has(String(a.id)) || syllabusPageSyllabusFileIds.has(String(a.id)) || /syllabus/i.test(syllabusFileName(a)))
        || Number(linkedRelevantFileIds.has(String(b.id))) - Number(linkedRelevantFileIds.has(String(a.id))));
    // A document on the Syllabus page is the syllabus: send only it, so an
    // older or hidden syllabus elsewhere in the course can't be picked instead.
    const syllabusTabDocuments = courseInfoFiles.filter((file) => syllabusTabFileIds.has(String(file.id)));
    const candidateFiles = syllabusTabDocuments.length ? syllabusTabDocuments : courseInfoFiles;
    if (candidateFiles.length > MAX_SYLLABUS_DOCUMENT_COUNT) {
      scanWarnings.push(`Only the ${MAX_SYLLABUS_DOCUMENT_COUNT} most relevant linked syllabus documents were scanned.`);
    }
    const documentsToRead = candidateFiles.slice(0, MAX_SYLLABUS_DOCUMENT_COUNT);
    let remainingDocumentBytes = MAX_SYLLABUS_DOCUMENT_BYTES;
    let attemptedDocumentCount = 0;
    for (const file of documentsToRead) {
      if (file.id == null) continue;
      attemptedDocumentCount += 1;
      if (attemptedDocumentCount > MAX_SYLLABUS_DOCUMENT_COUNT) break;
      if (typeof file.size === 'number' && file.size > remainingDocumentBytes) {
        scanWarnings.push(`Skipped “${syllabusFileName(file).slice(0, 80)}” because it exceeds the remaining document size limit.`);
        continue;
      }
      try {
        const metadata = file.url ? file : await getCanvasObject(origin, `${coursePath}/files/${encodeURIComponent(file.id)}`, 'course file');
        const source = await downloadSyllabusFile(origin, metadata);
        if (source.kind === 'text') {
          const sourceId = `file-${String(file.id)}`;
          const url = new URL(`/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(file.id)}?wrap=1`, origin).href;
          sources.push({ id: sourceId, title: source.name, url, type: 'Canvas text file', text: source.text });
          continue;
        }
        if (source.blob.size > remainingDocumentBytes) {
          scanWarnings.push(`Skipped “${syllabusFileName(file).slice(0, 80)}” because the combined document size limit was reached.`);
          continue;
        }
        remainingDocumentBytes -= source.blob.size;
        const sourceId = `file-${String(file.id)}`;
        const url = new URL(`/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(file.id)}?wrap=1`, origin).href;
        documents.push({ id: sourceId, title: source.name, url, type: source.type, blob: source.blob });
      } catch (error) {
        if (error instanceof CanvasSignedOutError) throw error;
        scanWarnings.push(`Could not read “${syllabusFileName(file).slice(0, 80)}” from Canvas.`);
      }
    }

    return {
      sources,
      documents,
      pageCount: sources.filter((source) => source.type === 'Canvas page' || source.type === 'Canvas syllabus page').length,
      pageLimitReached: false,
      scanWarnings,
    };
  }

  /** Downloads a file linked from the page the student selected as the syllabus. */
  async function downloadSyllabusAttachment(origin, courseId, attachment) {
    const endpoint = attachment?.apiEndpoint;
    const link = new URL(attachment?.url || '', origin);
    if (link.origin !== origin) throw new Error('The linked syllabus file must be hosted on the same Canvas site.');

    const endpointUrl = endpoint ? new URL(endpoint, origin) : null;
    if (endpointUrl && endpointUrl.origin !== origin) throw new Error('Canvas linked a file outside this Canvas site.');
    const match = (endpointUrl?.pathname || link.pathname).match(/\/files\/(\d+)/);
    if (!match) throw new Error('Canvas did not provide a valid file link.');

    const metadataPath = endpointUrl?.pathname || `/api/v1/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(match[1])}`;
    const metadata = await getCanvasObject(origin, metadataPath, 'syllabus file');
    return downloadSyllabusFile(origin, {
      ...metadata,
      display_name: metadata.display_name || attachment.title,
      url: metadata.url || metadata.download_url,
    });
  }

  /** Search syllabus files before falling back to Canvas's HTML syllabus/page. */
  async function findSyllabusSource(origin, courseId) {
    const filesPath = `/api/v1/courses/${encodeURIComponent(courseId)}/files?per_page=100`;
    const files = await getPaged(origin, filesPath).catch(() => []);
    const candidates = files.filter(supportedSyllabusFile)
      .sort((a, b) => Number(/syllabus/i.test(syllabusFileName(b))) - Number(/syllabus/i.test(syllabusFileName(a))));
    for (const file of candidates) {
      try {
        const metadata = file.url ? file : await getCanvasObject(
          origin,
          `/api/v1/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(file.id)}`,
          'syllabus file',
        );
        return await downloadSyllabusFile(origin, metadata);
      } catch {
        // Try another syllabus document before using the HTML fallback.
      }
    }

    const modulesPath = `/api/v1/courses/${encodeURIComponent(courseId)}/modules?include[]=items&search_term=syllabus&per_page=100`;
    const modules = await getPaged(origin, modulesPath).catch(() => []);
    for (const module of modules) {
      let items = Array.isArray(module.items) ? module.items : [];
      if (!items.length && module.id != null) {
        items = await getPaged(origin, `/api/v1/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(module.id)}/items?per_page=100`).catch(() => []);
      }
      for (const item of items) {
        if (!/syllabus/i.test(item?.title || '') || item.type !== 'File' || item.content_id == null) continue;
        try {
          const metadata = await getCanvasObject(
            origin,
            `/api/v1/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(item.content_id)}`,
            'syllabus file',
          );
          if (supportedSyllabusFile(metadata, item.title)) return await downloadSyllabusFile(origin, metadata);
        } catch {
          // Continue through module files in case another syllabus copy is available.
        }
      }
    }

    return null;
  }

  /** HTML syllabus body and module pages are the fallback after files. */
  async function findHtmlSyllabus(origin, courseId) {
    try {
      const course = await getCanvasObject(
        origin,
        `/api/v1/courses/${encodeURIComponent(courseId)}?include[]=syllabus_body`,
        'course syllabus',
      );
      const text = htmlToText(course.syllabus_body || '', MAX_SYLLABUS_LENGTH);
      if (text) return { name: 'Canvas course syllabus (HTML)', text };
    } catch {
      // Try an HTML page titled Syllabus below.
    }

    const modulesPath = `/api/v1/courses/${encodeURIComponent(courseId)}/modules?include[]=items&search_term=syllabus&per_page=100`;
    const modules = await getPaged(origin, modulesPath).catch(() => []);
    for (const module of modules) {
      let items = Array.isArray(module.items) ? module.items : [];
      if (!items.length && module.id != null) {
        items = await getPaged(origin, `/api/v1/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(module.id)}/items?per_page=100`).catch(() => []);
      }
      for (const item of items) {
        if (!/syllabus/i.test(item?.title || '') || item.type !== 'Page' || !item.page_url) continue;
        try {
          const page = await getCanvasObject(
            origin,
            `/api/v1/courses/${encodeURIComponent(courseId)}/pages/${encodeURIComponent(item.page_url)}`,
            'syllabus page',
          );
          const text = htmlToText(page.body || '', MAX_SYLLABUS_LENGTH);
          if (text) return { name: page.title || item.title || 'Canvas syllabus page (HTML)', text };
        } catch {
          // Continue in case another syllabus page is available.
        }
      }
    }

    return null;
  }

  /** Finds the strongest Canvas route to a syllabus without reading it yet. */
  async function findLikelySyllabusPath(origin, courseId) {
    const candidates = [];
    const add = (url, title, kind, score) => {
      if (!url) return;
      const target = new URL(url, origin);
      if (target.protocol !== 'https:') return;
      candidates.push({ url: target.href, title: title || 'Syllabus', kind, score });
    };

    try {
      const course = await getCanvasObject(
        origin,
        `/api/v1/courses/${encodeURIComponent(courseId)}?include[]=syllabus_body`,
        'course syllabus',
      );
      if (htmlToText(course.syllabus_body || '', MAX_SYLLABUS_LENGTH)) {
        add(`/courses/${encodeURIComponent(courseId)}/assignments/syllabus`, 'Course syllabus', 'Canvas syllabus page', 90);
      }
    } catch {
      // A syllabus may still be available as a file or module item.
    }

    const files = await getPaged(origin, `/api/v1/courses/${encodeURIComponent(courseId)}/files?per_page=100`).catch(() => []);
    for (const file of files) {
      if (!supportedSyllabusFile(file)) continue;
      const fileId = file.id;
      if (fileId == null) continue;
      add(`/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(fileId)}?wrap=1`, syllabusFileName(file), 'Canvas document', 100);
    }

    const pages = await getPaged(origin, `/api/v1/courses/${encodeURIComponent(courseId)}/pages?per_page=100`).catch(() => []);
    for (const pageSummary of pages.filter((page) => /syllabus/i.test(page.title || ''))) {
      add(`/courses/${encodeURIComponent(courseId)}/pages/${encodeURIComponent(pageSummary.url)}`, pageSummary.title, 'Canvas page', 105);
      try {
        const page = await getCanvasObject(
          origin,
          `/api/v1/courses/${encodeURIComponent(courseId)}/pages/${encodeURIComponent(pageSummary.url)}`,
          'syllabus page',
        );
        const anchors = [...String(page.body || '').matchAll(/<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)];
        for (const anchor of anchors) {
          const href = anchor[2].replace(/&amp;/g, '&');
          const linkText = htmlToText(anchor[3], 240);
          try {
            const target = new URL(href, origin);
            if (target.hostname === 'docs.google.com' && (/syllabus/i.test(linkText) || /syllabus/i.test(page.title || ''))) {
              add(target.href, linkText || page.title, 'Google Docs', 115);
            }
          } catch {
            // Ignore malformed links in a page body.
          }
        }
      } catch {
        // The Canvas page itself remains a useful candidate if its body is unavailable.
      }
    }

    const modules = await getPaged(
      origin,
      `/api/v1/courses/${encodeURIComponent(courseId)}/modules?include[]=items&search_term=syllabus&per_page=100`,
    ).catch(() => []);
    for (const module of modules) {
      let items = Array.isArray(module.items) ? module.items : [];
      if (!items.length && module.id != null) {
        items = await getPaged(origin, `/api/v1/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(module.id)}/items?per_page=100`).catch(() => []);
      }
      for (const item of items) {
        const title = String(item?.title || module.name || 'Syllabus');
        const hasSyllabusContext = /syllabus/i.test(title) || /syllabus/i.test(module.name || '');
        if (!hasSyllabusContext) continue;
        const score = /syllabus/i.test(item?.title || '') ? 110 : 75;
        if (item.type === 'Page' && item.page_url) {
          add(`/courses/${encodeURIComponent(courseId)}/pages/${encodeURIComponent(item.page_url)}`, title, 'Canvas page', score);
        } else if (item.type === 'File' && item.content_id != null) {
          try {
            const file = await getCanvasObject(
              origin,
              `/api/v1/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(item.content_id)}`,
              'syllabus file',
            );
            const name = syllabusFileName(file) || title;
            if (supportedSyllabusFile(file, title)) {
              add(`/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(item.content_id)}?wrap=1`, name, 'Canvas document', score + 5);
            }
          } catch {
            // Ignore inaccessible module files and consider the other candidates.
          }
        } else if (item.type === 'ExternalUrl' && item.external_url) {
          const url = new URL(item.external_url, origin);
          if (url.hostname === 'docs.google.com') add(url.href, title, 'Google Docs', score + 5);
        }
      }
    }

    const unique = [...new Map(candidates.map((candidate) => [candidate.url, candidate])).values()];
    unique.sort((a, b) => b.score - a.score);
    if (!unique.length) return null;
    const { score, ...best } = unique[0];
    return { ...best, confidence: score >= 100 ? 'high' : score >= 90 ? 'medium' : 'low' };
  }

  function isSubmitted(submission) {
    return Boolean(submission && (submission.submitted_at || submission.workflow_state === 'graded'));
  }

  function courseRole(course) {
    const enrollments = course.enrollments ?? [];
    const roles = enrollments.flatMap((enrollment) => [
      enrollment.type,
      enrollment.role,
      enrollment.role_name,
      enrollment.enrollment_type,
    ]).filter((role) => typeof role === 'string').map((role) => role.toLowerCase().replace(/[^a-z]/g, ''));
    const hasStudentEnrollment = roles.some((role) => role === 'student' || role === 'studentenrollment');
    const hasTaEnrollment = roles.some((role) =>
      role === 'ta' || role === 'taenrollment' || role.includes('teachingassistant'),
    );

    if (hasStudentEnrollment) return 'student';
    if (hasTaEnrollment) return 'ta';
    return 'other';
  }

  function isCurrentTerm(term) {
    if (!term?.start_at && !term?.end_at) return false;
    const start = term.start_at ? Date.parse(term.start_at) : -Infinity;
    const endValue = term.end_at;
    const end = endValue
      ? Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(endValue) ? `${endValue}T23:59:59.999Z` : endValue)
      : Infinity;
    const now = Date.now();
    return (!Number.isNaN(start) && now >= start) && (!Number.isNaN(end) && now <= end);
  }

  /**
   * The student's name for Rise's greeting: the name they go by in Canvas
   * ("short name"), or their full name. Null if Canvas doesn't say; the sync
   * works without it.
   */
  async function getStudentName(origin) {
    try {
      const response = await fetch(new URL('/api/v1/users/self', origin).href, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        return null;
      }

      const user = await response.json().catch(() => null);
      const name = user?.short_name || user?.name;

      return typeof name === 'string' && name.trim() ? name.trim() : null;
    } catch {
      return null;
    }
  }

  /**
   * Canvas files linked or embedded in an assignment's description, e.g.
   * `/courses/1/files/42?wrap=1` or an image at `/files/42/preview` (#200).
   */
  function findFileIds(html) {
    if (!html) return [];
    const ids = [...html.matchAll(/(?:href|src|data-api-endpoint)="[^"]*\/files\/(\d+)/g)].map((match) => match[1]);
    return [...new Set(ids)].slice(0, MAX_ASSIGNMENT_FILES);
  }

  /** Downloads one attached file, or returns null if Rise can't read its type. */
  async function downloadAssignmentFile(origin, fileId) {
    const file = await getCanvasObject(origin, `/api/v1/files/${encodeURIComponent(fileId)}`, 'attached file');
    const name = String(file.display_name || file.filename || `file-${fileId}`);
    const extension = name.toLowerCase().split('.').pop();

    if (!ASSIGNMENT_FILE_TYPES.includes(extension) || !file.url || file.size > MAX_SYLLABUS_FILE_BYTES) {
      return null;
    }

    const url = await canvasFileDownloadUrl(origin, file, file.url);
    if (url.protocol !== 'https:') return null;

    // Signed links redirect to Canvas's file storage on another domain, which
    // refuses requests sent with cookies. Try without them first, then with
    // them for links that need the session.
    let response = await fetch(url.href, { credentials: 'omit' }).catch(() => null);
    if (!response?.ok && url.origin === origin) {
      response = await fetch(url.href, { credentials: 'include' });
    }
    if (!response?.ok) throw new Error(`Canvas could not download "${name}" (HTTP ${response?.status ?? 'blocked'}).`);

    const blob = await response.blob();
    return blob.size && blob.size <= MAX_SYLLABUS_FILE_BYTES ? { name, blob } : null;
  }

  // Words a module item's title may have besides the assignment's, e.g.
  // "Project 3 Instructions.pdf" for "Project 3" (#200).
  const GENERIC_TITLE_WORDS = new Set([
    'pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'instructions', 'instruction', 'guide',
    'guidelines', 'details', 'description', 'prompt', 'handout', 'requirements', 'overview', 'assignment',
    'brief', 'spec', 'specs', 'slides', 'file', 'page', 'info', 'and', 'the', 'for', 'of',
  ]);

  /** Lowercase words, with letters and numbers split: "Project3.pdf" → project, 3, pdf. */
  function titleWords(title) {
    return String(title || '').toLowerCase().match(/[a-z]+|\d+/g) || [];
  }

  /**
   * True when a module item is about this assignment: it has the assignment's
   * title as whole words in order, and its other words are generic or from the
   * course code. "Project 3.pdf" matches "Project 3"; "Project 3 Peer Review"
   * and "Project 30" don't.
   */
  function isAboutAssignment(itemTitle, assignmentTitle, courseWords) {
    const item = titleWords(itemTitle);
    const wanted = titleWords(assignmentTitle);
    if (wanted.length === 0) return false;

    for (let start = 0; start + wanted.length <= item.length; start++) {
      if (!wanted.every((word, index) => item[start + index] === word)) continue;

      const others = [...item.slice(0, start), ...item.slice(start + wanted.length)];
      if (others.every((word) => GENERIC_TITLE_WORDS.has(word) || courseWords.has(word))) return true;
    }

    return false;
  }

  /**
   * For assignments with no description, the module pages and files about
   * them, e.g. a "Project3" page for "Project 3" (#200). Looks in the
   * assignment's own module when it's in one.
   * Returns a map of Canvas assignment ID → source IDs ("123" or "page:slug").
   */
  async function findModuleSources(origin, courseId, assignments, courseCode = '') {
    const modules = await getPaged(
      origin,
      `/api/v1/courses/${encodeURIComponent(courseId)}/modules?include[]=items&per_page=100`,
    ).catch(() => []);
    const courseWords = new Set(titleWords(courseCode));
    const sources = new Map();

    for (const assignment of assignments) {
      const own = modules.filter((module) =>
        (module.items || []).some((item) => item.type === 'Assignment' && String(item.content_id) === String(assignment.id)),
      );

      const ids = (own.length ? own : modules)
        .flatMap((module) => module.items || [])
        .filter((item) => isAboutAssignment(item.title, assignment.title, courseWords))
        .map((item) => {
          if (item.type === 'Page' && item.page_url) return `page:${item.page_url}`;
          if (item.type === 'File' && item.content_id != null) return String(item.content_id);
          return null;
        })
        .filter(Boolean);

      if (ids.length) sources.set(String(assignment.id), [...new Set(ids)].slice(0, MAX_ASSIGNMENT_FILES));
    }

    return sources;
  }

  /** A course page's text, and the files linked inside it. */
  async function readCoursePage(origin, courseId, pageUrl) {
    const page = await getCanvasObject(
      origin,
      `/api/v1/courses/${encodeURIComponent(courseId)}/pages/${encodeURIComponent(pageUrl)}`,
      'module page',
    );
    return { title: String(page.title || pageUrl), text: htmlToText(page.body, 20000), fileIds: findFileIds(page.body) };
  }

  /**
   * Canvas's anti-forgery token, which Canvas requires to send anything with
   * the student's session. It's in the _csrf_token cookie: the background reads
   * it with chrome.cookies, and a Canvas page from document.cookie.
   */
  async function getCsrfToken(origin) {
    let value = null;

    if (typeof chrome !== 'undefined' && chrome.cookies?.get) {
      value = (await chrome.cookies.get({ url: origin, name: '_csrf_token' }))?.value ?? null;
    } else if (typeof document !== 'undefined') {
      value = document.cookie.split('; ').find((cookie) => cookie.startsWith('_csrf_token='))?.slice(12) ?? null;
    }

    if (!value) throw new Error('Open Canvas and sign in, then try again.');
    return decodeURIComponent(value);
  }

  /** "Dr. Jane Smith" → "smith", to match the syllabus's professor to a teacher. */
  function lastName(name) {
    const words = String(name || '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').split(/\s+/).filter(Boolean);
    return words[words.length - 1] || '';
  }

  /**
   * Who to message for a class: the teacher matching the syllabus's
   * professor, or else every teacher (most classes have one).
   */
  async function findProfessors(origin, courseId, professorName) {
    const teachers = await getPaged(
      origin,
      `/api/v1/courses/${encodeURIComponent(courseId)}/users?enrollment_type[]=teacher&per_page=100`,
    );

    if (teachers.length === 0) throw new Error('Canvas lists no professor for this class.');

    const wanted = lastName(professorName);
    const match = wanted
      ? teachers.filter((teacher) => lastName(teacher.sortable_name?.split(',')[0] || teacher.name) === wanted)
      : [];

    return (match.length ? match : teachers).map((teacher) => String(teacher.id));
  }

  /**
   * Sends a Canvas message (Inbox) from the student to their professor, for
   * "Send in Canvas" on Ask for an extension.
   */
  async function sendCanvasMessage(origin, { canvasCourseId, professorName, subject, body }) {
    const recipients = await findProfessors(origin, canvasCourseId, professorName);
    const response = await fetch(new URL('/api/v1/conversations', origin).href, {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-CSRF-Token': await getCsrfToken(origin),
      },
      body: JSON.stringify({
        recipients,
        subject,
        body,
        context_code: `course_${canvasCourseId}`,
        // A separate message to each professor, never a group thread.
        group_conversation: false,
        force_new: true,
      }),
    });

    if (!response.ok) throw new Error(`Canvas couldn’t send the message (HTTP ${response.status}).`);
  }

  /** The student's current classes. */
  async function collectCourses(origin) {
    const courses = await getPaged(origin, '/api/v1/courses?enrollment_state=active&include[]=term&include[]=enrollments&per_page=100');

    return courses
      .filter((course) => course.name && !course.access_restricted_by_date)
      .map((course) => ({
        id: course.id,
        name: course.name,
        code: course.course_code || null,
        term: course.term?.name || null,
        courseRole: courseRole(course),
        isCurrentTerm: isCurrentTerm(course.term),
      }));
  }

  /** Everything Rise syncs, in the shape the canvas-extension function expects. */
  async function collect(origin) {
    const [courses, studentName] = await Promise.all([collectCourses(origin), getStudentName(origin)]);

    const assignmentLists = await Promise.all(
      courses.map((course) =>
        getPaged(origin, `/api/v1/courses/${course.id}/assignments?include[]=submission&per_page=100`)
          // A course can hide its assignments; sync the others anyway.
          .catch(() => [])
          .then((assignments) => assignments.map((assignment) => ({ assignment, course }))),
      ),
    );

    return {
      canvasDomain: new URL(origin).hostname,
      studentName,
      courses,
      assignments: assignmentLists.flat().map(({ assignment, course }) => ({
        id: assignment.id,
        courseId: course.id,
        title: assignment.name,
        description: htmlToText(assignment.description),
        dueAt: assignment.due_at,
        pointsPossible: assignment.points_possible,
        htmlUrl: assignment.html_url,
        submitted: isSubmitted(assignment.submission),
        // When it was turned in, so on-time work isn't dated by the sync (#175).
        submittedAt: assignment.submission?.submitted_at ?? null,
        submissionTypes: assignment.submission_types ?? null,
        fileIds: findFileIds(assignment.description),
      })),
    };
  }

  return { collect, collectCourses, sendCanvasMessage, downloadAssignmentFile, findModuleSources, readCoursePage, findSyllabusSource, findHtmlSyllabus, findLikelySyllabusPath, collectSyllabusSources, downloadSyllabusAttachment };
})();
