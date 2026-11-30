import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// Sizes from the "Mood trends" card on the Figma "Analytics Overview".
export const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    paddingTop: 16,
    paddingBottom: 10,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontFamily: fonts.heading.bold,
    fontSize: 16,
    color: colors.deepOlive,
  },
  // Same height as the chart, so the card doesn't jump when it loads.
  placeholder: {
    height: 72,
  },
  pressed: {
    opacity: 0.7,
  },
});
