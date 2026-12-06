import { StyleSheet } from 'react-native';

import { canvasColors, colors, statusColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// Spacing follows the Figma "Help - Email" screen. Text is larger than the
// Figma, which was too small to read comfortably on a phone.
export const styles = StyleSheet.create({
  form: {
    marginTop: 25,
    gap: 14,
  },
  fieldNote: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.mutedGrayGreen,
    marginTop: -8,
  },
  textInput: {
    paddingVertical: 12,
  },
  reasonInput: {
    minHeight: 56,
    textAlignVertical: 'top',
  },
  previewTitle: {
    fontFamily: fonts.heading.bold,
    fontSize: 17,
    color: colors.deepOlive,
    marginTop: 24,
    marginBottom: 8,
  },
  previewCard: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  // "Subject" above the subject, with a line before the message.
  subjectBlock: {
    gap: 2,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.mistGreen,
  },
  subjectLabel: {
    fontFamily: fonts.body.medium,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  subject: {
    fontFamily: fonts.body.semiBold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.deepOlive,
  },
  // TextInputs add their own padding; remove it so the editable email lines
  // up like plain text in the card.
  subjectInput: {
    padding: 0,
    textAlignVertical: 'top',
  },
  bodyInput: {
    padding: 0,
    textAlignVertical: 'top',
  },
  previewText: {
    fontFamily: fonts.body.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.deepOlive,
  },
  generating: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  message: {
    fontFamily: fonts.body.medium,
    fontSize: 13,
    color: colors.deepOlive,
    marginTop: 12,
  },
  primaryButton: {
    height: 50,
    marginTop: 18,
    borderRadius: 14,
    backgroundColor: colors.butterYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: fonts.heading.bold,
    fontSize: 15,
    color: colors.deepOlive,
  },
  // "Send in Canvas" and "Copy email" side by side.
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  actionButton: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  // In Canvas's color with its logo, since it sends in Canvas.
  canvasButton: {
    backgroundColor: canvasColors.brandOrange,
  },
  copyButton: {
    backgroundColor: colors.butterYellow,
  },
  // Same size as "Send in Canvas", so the two match.
  actionText: {
    flexShrink: 1,
    fontSize: 14,
  },
  canvasLogoCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softWhite,
  },
  canvasLogo: {
    width: 16,
    height: 16,
  },
  canvasButtonText: {
    flexShrink: 1,
    fontFamily: fonts.heading.bold,
    fontSize: 14,
    color: colors.softWhite,
  },
  sendStatus: {
    marginTop: 14,
    fontFamily: fonts.body.medium,
    fontSize: 13,
    lineHeight: 19,
    color: colors.eucalyptus,
  },
  sendStatusFailed: {
    color: statusColors.urgentRed,
  },
  // Right under the buttons, with the 44pt tap height doing the spacing.
  secondaryButton: {
    minHeight: 44,
    marginTop: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontFamily: fonts.body.medium,
    fontSize: 14,
    color: colors.eucalyptus,
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.7,
  },
});
