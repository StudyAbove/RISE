import { StyleSheet } from 'react-native';

import { TITLE_TOP_SPACE } from '../../../components/TabPageHeader.styles';
import { fonts } from '../../../theme/typography';
import { calendarColors } from '../calendarColors';

const BACKDROP_WIDTH = 252;
const BACKDROP_HEIGHT = 82;
const PERIOD_ROW_HEIGHT = 28;

export const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 15,
  },
  // Same height as the settings row on the other tabs.
  actionRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 6,
  },
  trailingActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  iconBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textArea: {
    marginTop: TITLE_TOP_SPACE,
  },
  // Invisible; only there for its size.
  textSpacer: {
    opacity: 0,
  },
  periodRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: PERIOD_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  labelBackdrop: {
    position: 'absolute',
    top: (PERIOD_ROW_HEIGHT - BACKDROP_HEIGHT) / 2,
    left: '50%',
    marginLeft: -BACKDROP_WIDTH / 2,
  },
  arrowButton: {
    paddingHorizontal: 1,
  },
  flipped: {
    transform: [{ scaleX: -1 }],
  },
  periodLabel: {
    fontFamily: fonts.heading.extraBold,
    fontSize: 20,
    color: calendarColors.labelText,
  },
});
