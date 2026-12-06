import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// The office hours card: a week strip instead of a block of text.
export const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  title: {
    fontFamily: fonts.heading.bold,
    fontSize: 16,
    color: colors.deepOlive,
    marginBottom: 12,
  },
  // Two days to a row.
  week: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  day: {
    width: '48.5%',
    padding: 10,
    gap: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  dayCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A day without office hours.
  dayCircleOff: {
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
  },
  dayLetter: {
    fontFamily: fonts.heading.bold,
    fontSize: 13,
    color: colors.deepOlive,
  },
  dayName: {
    fontFamily: fonts.heading.bold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  off: {
    color: colors.mutedGrayGreen,
    opacity: 0.7,
  },
  // One session's times, e.g. "9:00 – 9:30 AM".
  sessionText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  note: {
    marginTop: 10,
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    backgroundColor: colors.warmCream,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
  },
  chipText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 13,
    color: colors.deepOlive,
  },
  linkChip: {
    backgroundColor: colors.eucalyptus,
    borderColor: colors.eucalyptus,
  },
  linkText: {
    color: colors.softWhite,
  },
  pressed: {
    opacity: 0.7,
  },
});
