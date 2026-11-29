import { StyleSheet } from 'react-native';

import { colors, statusColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// How far a short swipe opens the row to show its button.
export const REVEAL_WIDTH = 96;

export const styles = StyleSheet.create({
  // Same corners as the assignment card, so the color only shows behind it.
  background: {
    ...StyleSheet.absoluteFill,
    borderRadius: 15,
    justifyContent: 'center',
  },
  // Swiping right reveals the left edge; swiping left reveals the right edge.
  right: {
    alignItems: 'flex-start',
  },
  left: {
    alignItems: 'flex-end',
  },
  done: {
    backgroundColor: colors.eucalyptus,
  },
  undo: {
    backgroundColor: statusColors.urgentRed,
  },
  button: {
    width: REVEAL_WIDTH,
    height: '100%',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontFamily: fonts.heading.bold,
    fontSize: 15,
    color: colors.softWhite,
  },
});
