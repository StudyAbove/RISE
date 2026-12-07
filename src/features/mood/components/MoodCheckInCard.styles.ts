import { StyleSheet } from 'react-native';

import { colors, statusColors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';

const ICON_SIZE = 30;

// A compact card for Home's carousel, next to the weekly forecast.
export const styles = StyleSheet.create({
  card: {
    paddingTop: 16,
    paddingBottom: 14,
    paddingHorizontal: 14,
    backgroundColor: colors.softWhite,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    borderRadius: 16,
  },
  title: {
    fontFamily: fonts.heading.bold,
    fontSize: 17,
    color: colors.deepOlive,
  },
  subtitle: {
    ...textStyles.subtitle,
    color: colors.mutedGrayGreen,
    marginTop: 3,
  },
  // The five moods in a row.
  moods: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
  },
  mood: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 2,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  // Rated already: a soft green, so the student sees what's left.
  moodRated: {
    backgroundColor: colors.mistGreen,
  },
  // The one being rated now.
  moodSelected: {
    borderColor: colors.butterYellow,
    backgroundColor: colors.paleSun,
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    tintColor: colors.deepOlive,
  },
  moodLabel: {
    marginTop: 4,
    fontFamily: fonts.body.semiBold,
    fontSize: 10,
    color: colors.deepOlive,
  },
  moodValue: {
    marginTop: 1,
    ...textStyles.tinyLabel,
    color: colors.mutedGrayGreen,
  },
  moodValueSet: {
    color: colors.deepOlive,
  },
  rating: {
    marginTop: 12,
  },
  ratingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  ratingLabel: {
    fontFamily: fonts.heading.semiBold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  ratingValue: {
    fontFamily: fonts.body.semiBold,
    fontSize: 13,
    color: colors.mutedGrayGreen,
  },
  // "A little" and "A lot" under the ends of the slider.
  scaleEnds: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -6,
  },
  scaleEnd: {
    ...textStyles.tinyLabel,
    color: colors.mutedGrayGreen,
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
    marginTop: 8,
  },
  error: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  errorText: {
    ...textStyles.body,
    fontSize: 13,
    color: statusColors.urgentRed,
    textAlign: 'center',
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
