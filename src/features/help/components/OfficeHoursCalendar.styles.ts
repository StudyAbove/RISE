import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

/** Height of one hour. A half-hour time block is half of it. */
export const HOUR_HEIGHT = 72;

export const CARD_PADDING = 12;

/** The screen's side margins plus the card's padding and border, around a page. */
export const PAGE_INSET = 2 * 37 + 2 * CARD_PADDING + 4;

const GUTTER_WIDTH = 46;
const DAY_HEADER_HEIGHT = 28;

// A small version of the calendar's Day and 2 Day views.
export const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    padding: CARD_PADDING,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  headerText: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.heading.bold,
    fontSize: 16,
    color: colors.deepOlive,
  },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mistGreen,
  },
  arrowOff: {
    opacity: 0.35,
  },
  flipped: {
    transform: [{ scaleX: -1 }],
  },
  page: {
    flexDirection: 'row',
  },
  gutter: {
    width: GUTTER_WIDTH,
  },
  dayHeaderSpace: {
    height: DAY_HEADER_HEIGHT,
  },
  hourLabel: {
    position: 'absolute',
    left: 0,
    // Centred on its hour line.
    marginTop: -8,
    fontFamily: fonts.body.medium,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  column: {
    flex: 1,
    marginLeft: 4,
  },
  dayHeader: {
    height: DAY_HEADER_HEIGHT,
    textAlign: 'center',
    fontFamily: fonts.body.semiBold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  grid: {
    position: 'relative',
  },
  hourLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: colors.mistGreen,
  },
  // Office hours, as a soft yellow band.
  session: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 8,
    backgroundColor: colors.paleSun,
  },
  // The student's own events, in gray like other calendars' events.
  event: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 8,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.mistGreen,
  },
  eventText: {
    fontFamily: fonts.body.medium,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  // A free time to tap: fills its half hour inside the band.
  time: {
    position: 'absolute',
    left: 6,
    right: 6,
    height: HOUR_HEIGHT / 2 - 4,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.eucalyptus,
    backgroundColor: colors.softWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeChosen: {
    backgroundColor: colors.eucalyptus,
  },
  timeText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  timeTextChosen: {
    color: colors.softWhite,
  },
  noTimes: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.body.medium,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  pageCount: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  pressed: {
    opacity: 0.7,
  },
});
