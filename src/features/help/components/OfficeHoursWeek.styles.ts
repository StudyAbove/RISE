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
  week: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A day without office hours.
  dayCircleOff: {
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
  },
  dayName: {
    fontFamily: fonts.heading.bold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  dayNameOff: {
    color: colors.mutedGrayGreen,
    opacity: 0.6,
  },
  dayLabel: {
    fontFamily: fonts.body.medium,
    fontSize: 12,
    color: colors.deepOlive,
  },
  // One session's times, e.g. "9–9:30a".
  session: {
    alignSelf: 'stretch',
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: 8,
    alignItems: 'center',
  },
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
