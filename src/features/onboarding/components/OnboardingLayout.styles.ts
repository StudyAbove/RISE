import { StyleSheet } from 'react-native';

import { colors, onboardingColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.warmCream,
  },

  background: {
    position: 'absolute',
    left: 0,
    opacity: 0.75,
  },

  scrollView: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
  },

  // Floats over the scroll view, so the card can slide up beneath it.
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 23,
  },

  headerLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  wordmark: {
    fontFamily: fonts.heading.extraBold,
    fontSize: 24,
    letterSpacing: 2.4,
    color: onboardingColors.wordmark,
  },

  card: {
    flexGrow: 1,
    paddingTop: 37,
    paddingHorizontal: 38,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: colors.warmCream,
  },

  content: {
    flexGrow: 1,
    marginBottom: 20,
  },
});
