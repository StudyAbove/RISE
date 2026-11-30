import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

/** Height of one hour in the preview. */
export const HOUR_HEIGHT = 34;

const GUTTER = 44;

// A small version of the calendar's Day view (Figma "Calendar - Day View").
export const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  dayTitle: {
    fontFamily: fonts.heading.bold,
    fontSize: 13,
    color: colors.deepOlive,
    marginBottom: 10,
  },
  grid: {
    position: 'relative',
  },
  hourRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    // Centre the line on the hour.
    marginTop: -7,
  },
  hourLabel: {
    width: GUTTER,
    fontFamily: fonts.body.regular,
    fontSize: 10,
    color: colors.mutedGrayGreen,
  },
  hourLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.mistGreen,
  },
  event: {
    position: 'absolute',
    left: GUTTER + 4,
    right: 0,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.mistGreen,
  },
  eventText: {
    fontFamily: fonts.body.medium,
    fontSize: 10,
    color: colors.mutedGrayGreen,
  },
  suggested: {
    backgroundColor: colors.eucalyptus,
  },
  suggestedText: {
    color: colors.softWhite,
  },
});
