import { StyleSheet } from 'react-native';

import { colors } from '../theme/colors';

const DOT_SIZE = 7;

export const styles = StyleSheet.create({
  // Each card keeps its own height instead of stretching to the tallest.
  slide: {
    alignSelf: 'flex-start',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: colors.mistGreen,
  },
  // The card in view: a longer pill, like the onboarding dots.
  dotActive: {
    width: DOT_SIZE * 2.5,
    backgroundColor: colors.softSage,
  },
});
