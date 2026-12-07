import { StyleSheet } from 'react-native';

import { colors, statusColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// Shared by the help screens' fields: "Class", "Assignment", "Reason".
// Text is a little larger than the Figma "Help" screens so it's easy to read.
export const fieldStyles = StyleSheet.create({
  label: {
    fontFamily: fonts.body.semiBold,
    fontSize: 13,
    color: colors.mutedGrayGreen,
    marginBottom: 5,
  },
  box: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  // A field the student is typing in or has open.
  boxOpen: {
    borderColor: colors.softSage,
  },
  value: {
    fontFamily: fonts.body.regular,
    fontSize: 15,
    color: colors.deepOlive,
  },
  placeholder: {
    color: colors.mutedGrayGreen,
  },
});

export const styles = StyleSheet.create({
  label: fieldStyles.label,
  box: {
    ...fieldStyles.box,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  boxOpen: fieldStyles.boxOpen,
  boxDisabled: {
    opacity: 0.6,
  },
  value: {
    ...fieldStyles.value,
    flex: 1,
  },
  placeholder: fieldStyles.placeholder,
  // The class's color, before its name.
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  // The chevron sits in a small round button, so the box reads as tappable.
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mistGreen,
  },
  chevronOpen: {
    backgroundColor: colors.paleSun,
  },
  // The open list: a soft card right under the box.
  panel: {
    marginTop: 8,
    padding: 6,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
    shadowColor: colors.deepOlive,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  list: {
    maxHeight: 280,
  },
  option: {
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 10,
  },
  optionSelected: {
    backgroundColor: colors.mistGreen,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    fontFamily: fonts.body.semiBold,
    fontSize: 15,
    color: colors.deepOlive,
  },
  optionDescription: {
    fontFamily: fonts.body.regular,
    fontSize: 13,
    color: colors.mutedGrayGreen,
  },
  urgent: {
    color: statusColors.urgentRed,
  },
  pressed: {
    opacity: 0.7,
  },
});
