import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { differenceInHours, format } from 'date-fns';

import {
  fetchCanvasConnection,
  fetchCanvasCourses,
  type CanvasCourse,
} from '../../../repositories/canvasRepository';
import {
  fetchCanvasMessage,
  queueCanvasMessage,
  type CanvasMessage,
} from '../../../repositories/canvasMessagesRepository';
import {
  ExtensionEmailError,
  fetchOpenAssignmentsForCourse,
  requestExtensionEmail,
  type ExtensionEmail,
  type OpenAssignment,
} from '../../../repositories/extensionEmailRepository';
import { colors } from '../../../theme/colors';
import { getCourseColor } from '../../../theme/courseColors';
import { getCourseTitle } from '../../canvas/utils/courseNames';
import { HelpToolLayout } from '../components/HelpToolLayout';
import { SelectField } from '../components/SelectField';
import { SendInCanvasModal } from '../components/SendInCanvasModal';
import { fieldStyles } from '../components/SelectField.styles';
import {
  formatEmailForCopy,
  getMissingFieldsMessage,
} from '../utils/extensionEmail';
import CopyIcon from '../../../../assets/icons/copy.svg';
import { styles } from './ExtensionEmailScreen.styles';

// The Assignment dropdown's last option, for work that isn't in the list.
const TYPE_MY_OWN = 'type-my-own';

// How long "Copied!" shows on the button.
const COPIED_MS = 2000;

// How often to check on an email waiting to be sent in Canvas.
const SEND_CHECK_MS = 5000;

const CANVAS_LOGO = require('../../../../assets/icons/canvas/canvas-logo.png');

/** What "Send in Canvas" is doing, in words. */
function sendStatusText(sent: CanvasMessage) {
  switch (sent.status) {
    case 'waiting':
      return 'Waiting for the Rise extension to send it. It checks every 2 minutes while Chrome is open.';
    case 'sending':
      return 'Sending in Canvas…';
    case 'sent':
      return 'Sent to your professor in Canvas.';
    case 'failed':
      return `Couldn’t send it in Canvas: ${sent.error ?? 'please try again.'}`;
  }
}

type OpenList = 'class' | 'assignment' | null;
type LoadStatus = 'loading' | 'ready' | 'error';

function courseLabel(course: CanvasCourse) {
  return course.code ?? course.name;
}

// Due within this many hours shows in red in the Assignment list.
const DUE_SOON_HOURS = 48;

/** "Due Fri, Nov 13", so similar names are easy to tell apart. */
function dueLabel(assignment: OpenAssignment) {
  return assignment.dueAt ? `Due ${format(assignment.dueAt, 'EEE, MMM d')}` : 'No due date';
}

/**
 * "Ask for an extension", opened from the help menu (#70). The student picks
 * a class and assignment, and Claude writes a short, polite email to the
 * professor that they can edit (#73), copy and send (#72).
 */
export function ExtensionEmailScreen() {
  const [courses, setCourses] = useState<CanvasCourse[]>([]);
  const [coursesStatus, setCoursesStatus] = useState<LoadStatus>('loading');
  const [courseId, setCourseId] = useState<string | null>(null);

  const [assignments, setAssignments] = useState<OpenAssignment[]>([]);
  // A saved assignment's ID, TYPE_MY_OWN, or null before choosing.
  const [assignmentChoice, setAssignmentChoice] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [reason, setReason] = useState('');
  const [openList, setOpenList] = useState<OpenList>(null);

  const [email, setEmail] = useState<ExtensionEmail | null>(null);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // "Send in Canvas": only with the Rise extension connected, since it sends.
  const [canvasConnected, setCanvasConnected] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [sent, setSent] = useState<CanvasMessage | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The student's synced classes, for the Class dropdown.
  useEffect(() => {
    let active = true;

    fetchCanvasCourses()
      .then((loaded) => {
        if (!active) return;
        setCourses(loaded.filter((course) => course.syncEnabled));
        setCoursesStatus('ready');
      })
      .catch(() => {
        if (active) setCoursesStatus('error');
      });

    return () => {
      active = false;
    };
  }, []);

  // The chosen class's unfinished assignments. If they can't load, the
  // student can still type the assignment.
  useEffect(() => {
    let active = true;
    setAssignments([]);

    if (!courseId) return;

    fetchOpenAssignmentsForCourse(courseId)
      .then((loaded) => {
        if (active) setAssignments(loaded);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [courseId]);

  // Whether the extension has synced, so it can send in Canvas.
  useEffect(() => {
    let active = true;

    fetchCanvasConnection()
      .then((connection) => {
        if (active) setCanvasConnected(connection?.lastSyncedAt != null);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Follow a queued email until the extension reports it sent or failed.
  useEffect(() => {
    if (!sent || sent.status === 'sent' || sent.status === 'failed') return;

    const timer = setInterval(() => {
      fetchCanvasMessage(sent.id)
        .then((latest) => {
          if (latest && latest.status !== sent.status) setSent(latest);
        })
        .catch(() => {});
    }, SEND_CHECK_MS);

    return () => clearInterval(timer);
  }, [sent]);

  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  const course = courses.find((option) => option.id === courseId) ?? null;
  const savedAssignment = assignments.find((assignment) => assignment.id === assignmentChoice) ?? null;
  const assignmentTitle = savedAssignment?.title ?? (assignmentChoice === TYPE_MY_OWN ? customTitle : '');

  // Each class with its color and full name, like its assignment cards.
  const classOptions = useMemo(
    () =>
      courses.map((option) => ({
        value: option.id,
        label: courseLabel(option),
        description: getCourseTitle(option.name, option.code) ?? undefined,
        accent: getCourseColor(option.color).color,
      })),
    [courses],
  );
  // Each assignment with its due date, in red when it's due within 2 days.
  const assignmentOptions = useMemo(() => {
    const now = new Date();

    return [
      ...assignments.map((assignment) => ({
        value: assignment.id,
        label: assignment.title,
        description: dueLabel(assignment),
        urgent: assignment.dueAt !== null && differenceInHours(assignment.dueAt, now) < DUE_SOON_HOURS,
      })),
      { value: TYPE_MY_OWN, label: 'Type my own', description: 'For work that isn’t in the list' },
    ];
  }, [assignments]);

  const toggleList = (list: Exclude<OpenList, null>) =>
    setOpenList((current) => (current === list ? null : list));

  const chooseClass = (id: string) => {
    setCourseId(id);
    setAssignmentChoice(null);
    setOpenList(null);
    setMessage(null);
  };

  const chooseAssignment = (choice: string) => {
    setAssignmentChoice(choice);
    setOpenList(null);
    setMessage(null);
  };

  async function generateEmail() {
    if (generating) return;

    // Ask for anything missing before calling Claude (AC 3).
    const missing = getMissingFieldsMessage(course !== null, assignmentTitle);

    if (missing || !course) {
      setMessage(missing);
      return;
    }

    setGenerating(true);
    setMessage(null);
    setOpenList(null);
    setSent(null);

    try {
      setEmail(
        await requestExtensionEmail({
          courseId: course.id,
          className: courseLabel(course),
          assignmentTitle: assignmentTitle.trim(),
          dueAt: savedAssignment?.dueAt ?? null,
          reason: reason.trim() || null,
        }),
      );
    } catch (error) {
      setMessage(
        error instanceof ExtensionEmailError && error.code === 'ai_disabled'
          ? 'AI features are turned off in Settings, so RISE can’t write this email.'
          : error instanceof ExtensionEmailError && error.code === 'ai_unavailable'
            ? 'Writing emails isn’t available right now. Please try again later.'
            : 'Couldn’t write the email. Please try again.',
      );
    } finally {
      setGenerating(false);
    }
  }

  async function sendInCanvas() {
    setConfirmSend(false);
    if (!email || !course) return;

    setMessage(null);

    try {
      setSent(
        await queueCanvasMessage({
          courseId: course.id,
          assignmentId: savedAssignment?.id ?? null,
          subject: email.subject,
          body: email.body,
        }),
      );
    } catch {
      setMessage('Couldn’t send it in Canvas. Please try again.');
    }
  }

  function editEmail(changes: Partial<ExtensionEmail>) {
    setEmail((current) => (current ? { ...current, ...changes } : current));
    // "Copied!" no longer describes what's on screen after an edit.
    setCopied(false);
  }

  async function copyEmail() {
    if (!email) return;

    await Clipboard.setStringAsync(formatEmailForCopy(email));

    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <HelpToolLayout
      hills
      title="Ask for an extension"
      subtitle="Need more time on an assignment? Pick the class and assignment, add a reason if you want, and RISE writes a polite email to your professor asking for an extension."
    >
      <View style={styles.form}>
        <SelectField
          label="Class"
          placeholder={coursesStatus === 'loading' ? 'Loading your classes…' : 'Select a class'}
          options={classOptions}
          selectedValue={courseId}
          open={openList === 'class'}
          onToggle={() => toggleList('class')}
          onSelect={chooseClass}
          disabled={coursesStatus !== 'ready' || courses.length === 0}
        />
        {coursesStatus === 'error' && (
          <Text accessibilityRole="alert" style={styles.fieldNote}>
            Couldn’t load your classes. Go back and try again.
          </Text>
        )}
        {coursesStatus === 'ready' && courses.length === 0 && (
          <Text style={styles.fieldNote}>Sync your Canvas classes to choose one here.</Text>
        )}

        <SelectField
          label="Assignment"
          placeholder={course ? 'Select an assignment' : 'Choose a class first'}
          options={assignmentOptions}
          selectedValue={assignmentChoice}
          open={openList === 'assignment'}
          onToggle={() => toggleList('assignment')}
          onSelect={chooseAssignment}
          disabled={!course}
        />
        {assignmentChoice === TYPE_MY_OWN && (
          <TextInput
            accessibilityLabel="Assignment name"
            value={customTitle}
            onChangeText={(text) => {
              setCustomTitle(text);
              setMessage(null);
            }}
            placeholder="e.g. Milestone 4 report"
            placeholderTextColor={colors.mutedGrayGreen}
            maxLength={300}
            autoFocus
            style={[fieldStyles.box, fieldStyles.value, styles.textInput]}
          />
        )}

        <View>
          <Text style={fieldStyles.label}>Reason (optional)</Text>
          <TextInput
            accessibilityLabel="Reason (optional)"
            value={reason}
            onChangeText={setReason}
            placeholder="Tap to add a reason (optional)"
            placeholderTextColor={colors.mutedGrayGreen}
            maxLength={500}
            multiline
            style={[fieldStyles.box, fieldStyles.value, styles.textInput, styles.reasonInput]}
          />
        </View>
      </View>

      {message && (
        <Text accessibilityRole="alert" style={styles.message}>
          {message}
        </Text>
      )}

      {/* Generate comes right after the form; the email shows once it's written. */}
      {!email && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: generating, busy: generating }}
          disabled={generating}
          onPress={() => void generateEmail()}
          style={({ pressed }) => [styles.primaryButton, generating && styles.disabled, pressed && styles.pressed]}
        >
          <Text style={styles.primaryButtonText}>{generating ? 'Writing…' : 'Generate email'}</Text>
        </Pressable>
      )}

      {(generating || email) && (
        <>
          <Text accessibilityRole="header" style={styles.previewTitle}>
            Your email
          </Text>
          <View style={styles.previewCard} accessibilityLiveRegion="polite">
            {generating ? (
              <View style={styles.generating}>
                <ActivityIndicator color={colors.deepOlive} />
                <Text style={styles.previewText}>Writing your email…</Text>
              </View>
            ) : email ? (
              // Editable so the student can personalize the email before copying it (#73).
              <>
                {/* The label sits above the subject, so the two never misalign. */}
                <View style={styles.subjectBlock}>
                  <Text style={styles.subjectLabel}>Subject</Text>
                  <TextInput
                    accessibilityLabel="Email subject"
                    value={email.subject}
                    onChangeText={(subject) => editEmail({ subject })}
                    multiline
                    scrollEnabled={false}
                    style={[styles.subject, styles.subjectInput]}
                  />
                </View>
                <TextInput
                  accessibilityLabel="Email message"
                  value={email.body}
                  onChangeText={(body) => editEmail({ body })}
                  multiline
                  scrollEnabled={false}
                  style={[styles.previewText, styles.bodyInput]}
                />
              </>
            ) : null}
          </View>
        </>
      )}

      {email && (
        <>
          {sent && (
            <Text
              accessibilityRole="alert"
              style={[styles.sendStatus, sent.status === 'failed' && styles.sendStatusFailed]}
            >
              {sendStatusText(sent)}
            </Text>
          )}

          {/* Send in Canvas above Copy; only Copy is left once it's sent. */}
          <View style={styles.actionRow}>
            {(!sent || sent.status === 'failed') && (
              // Sends from the student's Canvas account through the Rise extension.
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sent?.status === 'failed' ? 'Try sending in Canvas again' : 'Send in Canvas'}
                accessibilityHint="Asks before sending this email to your professor as a Canvas message"
                accessibilityState={{ disabled: !canvasConnected }}
                disabled={!canvasConnected}
                onPress={() => setConfirmSend(true)}
                style={({ pressed }) => [
                  styles.actionButton,
                  styles.canvasButton,
                  !canvasConnected && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.canvasLogoCircle}>
                  <Image source={CANVAS_LOGO} style={styles.canvasLogo} accessibilityIgnoresInvertColors />
                </View>
                <Text numberOfLines={1} style={styles.canvasButtonText}>
                  {sent?.status === 'failed' ? 'Try sending in Canvas again' : 'Send in Canvas'}
                </Text>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copied ? 'Copied!' : 'Copy email'}
              onPress={() => void copyEmail()}
              style={({ pressed }) => [styles.actionButton, styles.copyButton, pressed && styles.pressed]}
            >
              <CopyIcon width={18} height={18} />
              <Text numberOfLines={1} style={[styles.primaryButtonText, styles.actionText]}>
                {copied ? 'Copied!' : 'Copy email'}
              </Text>
            </Pressable>
          </View>

          {(!sent || sent.status === 'failed') && !canvasConnected && (
            <Text style={styles.fieldNote}>
              Connect the Rise Chrome extension in Settings → Canvas to send from here.
            </Text>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: generating }}
            disabled={generating}
            onPress={() => void generateEmail()}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryButtonText}>Write it again</Text>
          </Pressable>
        </>
      )}
      <SendInCanvasModal
        visible={confirmSend}
        classLabel={course ? courseLabel(course) : 'class'}
        onCancel={() => setConfirmSend(false)}
        onSend={() => void sendInCanvas()}
      />
    </HelpToolLayout>
  );
}
