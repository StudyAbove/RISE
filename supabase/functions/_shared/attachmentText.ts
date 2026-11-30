// Shared by the Edge Functions that read an assignment's instructions (#200).

/** A description with any text read from its attached files after it. */
export function withAttachmentText(
  description: string | null,
  attachmentText: string | null,
): string | null {
  const text = description?.trim() || null;
  const fromFiles = attachmentText?.trim();

  if (!fromFiles) return text;

  return [text, `From the attached files:\n${fromFiles}`].filter(Boolean).join('\n\n');
}
