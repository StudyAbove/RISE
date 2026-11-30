import { StyleSheet } from 'react-native';

import { colors, statusColors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';

const ICON_SIZE = 36;

// Sizes and spacing follow the Figma "Mood check-in" card on the Home Page.
export const styles = StyleSheet.create({
  card: {
    marginTop: 21,
    paddingTop: 16,
    paddingBottom: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.softWhite,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    borderRadius: 14,
  },
  title: {
    fontFamily: fonts.heading.bold,
    fontSize: 20,
    color: colors.deepOlive,
  },
  subtitle: {
    ...textStyles.subtitle,
    color: colors.mutedGrayGreen,
    marginTop: 2,
  },
  moods: {
    marginTop: 10,
  },
  moodRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    tintColor: colors.deepOlive,
  },
  moodLabel: {
    width: 78,
    fontFamily: fonts.body.medium,
    fontSize: 14,
    color: colors.deepOlive,
  },
  value: {
    width: 28,
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
    textAlign: 'right',
  },
  button: {
    minHeight: 44,
    marginTop: 12,
    borderRadius: 14,
    backgroundColor: colors.butterYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Figma's button is grey until there's something to save.
  buttonDisabled: {
    backgroundColor: statusColors.progressTrack,
  },
  buttonText: {
    fontFamily: fonts.heading.bold,
    fontSize: 15,
    color: colors.deepOlive,
  },
  buttonTextDisabled: {
    color: colors.mutedGrayGreen,
  },
  // Confirmation after saving (#64).
  saved: {
    fontFamily: fonts.body.semiBold,
    fontSize: 13,
    color: colors.eucalyptus,
    textAlign: 'center',
    marginTop: 10,
  },
  error: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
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
  tagline: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
    textAlign: 'center',
    marginTop: 8,
  },
  pressed: {
    opacity: 0.7,
  },
});
