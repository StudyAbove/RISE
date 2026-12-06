import type { ExtensionEmail } from '../../../repositories/extensionEmailRepository';

/**
 * What to ask for before writing the email (#72, AC 3), or null when the
 * class and assignment are both filled in.
 */
export function getMissingFieldsMessage(hasClass: boolean, assignmentTitle: string): string | null {
  const hasAssignment = assignmentTitle.trim().length > 0;

  if (!hasClass && !hasAssignment) return 'Choose a class and an assignment first.';
  if (!hasClass) return 'Choose a class first.';
  if (!hasAssignment) return 'Choose or type the assignment first.';
  return null;
}

/** The subject and message together, for pasting into an email app. */
export function formatEmailForCopy(email: ExtensionEmail) {
  return `Subject: ${email.subject}\n\n${email.body}`;
}
