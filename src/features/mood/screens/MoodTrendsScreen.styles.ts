import { StyleSheet } from 'react-native';

import { colors, statusColors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';

// Sizes from the Figma "Analytics - Mood & Breaks" frame (393 wide).
export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.warmCream,
  },
  content: {
    paddingHorizontal: 38,
  },
  // The back button sits further left than the cards, as in Figma.
  backButton: {
    marginLeft: -18,
    alignSelf: 'flex-start',
  },
  title: {
    ...textStyles.screenHeading,
    color: colors.deepOlive,
    marginTop: 16,
  },
  subtitle: {
    ...textStyles.subtitle,
    color: colors.mutedGrayGreen,
    marginTop: 2,
  },
  rangeSelector: {
    marginTop: 16,
  },
  card: {
    marginTop: 16,
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  cardTitle: {
    fontFamily: fonts.heading.bold,
    fontSize: 16,
    color: colors.deepOlive,
    marginBottom: 14,
  },
  cardCaption: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
    marginTop: -10,
    marginBottom: 6,
  },
  status: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusText: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
  },
  errorText: {
    ...textStyles.body,
    fontSize: 13,
    color: statusColors.urgentRed,
  },
  retryText: {
    ...textStyles.link,
    color: colors.eucalyptus,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.7,
  },
});
