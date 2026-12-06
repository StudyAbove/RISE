import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

/** Height of one hour. A time pill fills most of its half hour. */
export const HOUR_HEIGHT = 76;

const CARD_PADDING = 12;
const CARD_BORDER = 2;

/** The screen's side margins plus the card's padding and border, around a page. */
export const PAGE_INSET = 2 * 37 + 2 * CARD_PADDING + 2 * CARD_BORDER;

const GUTTER_WIDTH = 48;
const DAY_HEADER_HEIGHT = 28;
/** Room above and below the grid, so the first and last hour labels show. */
export const LABEL_ROOM = 10;

// A small version of the calendar's Day and 2 Day views.
export const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    padding: CARD_PADDING,
    borderRadius: 18,
    borderWidth: CARD_BORDER,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
    // Pages never show outside the card while swiping.
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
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
    paddingVertical: LABEL_ROOM,
  },
  gutter: {
    width: GUTTER_WIDTH,
  },
  gutterHours: {
    position: 'relative',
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
  // Lighter than the hour lines, like a calendar's half hours.
  halfHourLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: colors.mistGreen,
    opacity: 0.45,
  },
  // Office hours: the class's tint, with a stripe of its color down the side.
  session: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 10,
    borderLeftWidth: 4,
  },
  // The student's own events, in gray.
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
  // A free time: a rounded pill inside its half hour.
  time: {
    position: 'absolute',
    left: 12,
    right: 8,
    height: HOUR_HEIGHT / 2 - 6,
    borderRadius: 999,
    borderWidth: 1.5,
    backgroundColor: colors.softWhite,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  timeText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  timeTextChosen: {
    fontFamily: fonts.heading.bold,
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
    marginTop: 4,
    textAlign: 'center',
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  pressed: {
    opacity: 0.7,
  },
});
