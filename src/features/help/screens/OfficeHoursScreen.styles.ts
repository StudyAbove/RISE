import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';
import { fieldStyles } from '../components/SelectField.styles';

// Sizes follow the Figma "Help - Office Hours" screen: 44pt time slots and a
// 50pt "Add to calendar" button, like the "Help - Email" fields.
export const styles = StyleSheet.create({
  form: {
    marginTop: 25,
  },
  section: {
    marginTop: 20,
  },
  loading: {
    marginTop: 28,
  },
  note: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.mutedGrayGreen,
    marginTop: 6,
  },
  infoCard: {
    padding: 14,
    gap: 4,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // The class's own color, like on its assignment cards.
  courseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  infoTitle: {
    flexShrink: 1,
    fontFamily: fonts.heading.bold,
    fontSize: 14,
    color: colors.deepOlive,
    marginBottom: 2,
  },
  infoText: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.deepOlive,
  },
  link: {
    fontFamily: fonts.body.medium,
    fontSize: 12,
    lineHeight: 17,
    color: colors.eucalyptus,
    textDecorationLine: 'underline',
  },
  sectionTitle: {
    fontFamily: fonts.heading.bold,
    fontSize: 15,
    color: colors.deepOlive,
    marginTop: 20,
    marginBottom: 6,
  },
  day: {
    marginTop: 10,
  },
  dayHeading: {
    fontFamily: fonts.body.semiBold,
    fontSize: 12,
    color: colors.mutedGrayGreen,
    marginBottom: 6,
  },
  // A day's times side by side, wrapping onto more rows when they don't fit.
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // The Figma "Slot" boxes, sized to fit a few per row.
  chip: {
    ...fieldStyles.box,
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipChosen: {
    borderColor: colors.eucalyptus,
    backgroundColor: colors.mistGreen,
  },
  chipText: fieldStyles.value,
  chipTextChosen: {
    fontFamily: fonts.body.semiBold,
  },
  moreButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  emailCard: {
    padding: 14,
    gap: 10,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  emailText: {
    padding: 0,
    fontFamily: fonts.body.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.deepOlive,
    textAlignVertical: 'top',
  },
  emailSubject: {
    fontFamily: fonts.body.semiBold,
  },
  primaryButton: {
    height: 50,
    marginTop: 18,
    borderRadius: 14,
    backgroundColor: colors.butterYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // After adding: green, with a check and when it's for.
  addedButton: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.eucalyptus,
  },
  addedText: {
    color: colors.softWhite,
  },
  primaryButtonText: {
    fontFamily: fonts.heading.bold,
    fontSize: 15,
    color: colors.deepOlive,
  },
  secondaryButton: {
    minHeight: 44,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontFamily: fonts.body.medium,
    fontSize: 13,
    color: colors.eucalyptus,
  },
  message: {
    fontFamily: fonts.body.medium,
    fontSize: 12,
    color: colors.deepOlive,
    marginTop: 12,
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.7,
  },
});
