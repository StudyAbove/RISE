import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// How far a short swipe opens the row to show "Done".
export const REVEAL_WIDTH = 96;

export const styles = StyleSheet.create({
  // Same corners as the assignment card, so the green only shows behind it.
  background: {
    ...StyleSheet.absoluteFill,
    borderRadius: 15,
    backgroundColor: colors.eucalyptus,
    justifyContent: 'center',
  },
  doneButton: {
    width: REVEAL_WIDTH,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    fontFamily: fonts.heading.bold,
    fontSize: 15,
    color: colors.softWhite,
  },
});
