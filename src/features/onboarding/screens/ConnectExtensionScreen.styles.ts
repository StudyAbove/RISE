import { StyleSheet } from 'react-native';

import { colors, onboardingColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// Spacing and colors follow the other onboarding steps, e.g. "Connect your classes".
export const styles = StyleSheet.create({
  steps: {
    marginTop: 22,
    paddingHorizontal: 18,
    gap: 12,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onboardingColors.iconCircle,
  },
  stepNumberText: {
    fontFamily: fonts.heading.bold,
    fontSize: 13,
    color: onboardingColors.iconGreen,
  },
  stepText: {
    flex: 1,
    fontFamily: fonts.body.regular,
    fontSize: 14,
    lineHeight: 20,
    color: onboardingColors.heading,
  },
  // The code, big and easy to read off the phone.
  codeCard: {
    marginTop: 24,
    marginHorizontal: 18,
    minHeight: 132,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeLabel: {
    fontFamily: fonts.body.medium,
    fontSize: 13,
    color: onboardingColors.bodyText,
  },
  code: {
    marginTop: 6,
    fontFamily: fonts.heading.bold,
    fontSize: 40,
    letterSpacing: 4,
    color: onboardingColors.heading,
  },
  loading: {
    marginVertical: 16,
  },
  codeDetail: {
    marginTop: 4,
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: onboardingColors.bodyText,
  },
  newCodeButton: {
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.mistGreen,
  },
  newCodeText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 14,
    color: onboardingColors.heading,
  },
  connected: {
    alignItems: 'center',
    gap: 10,
  },
  connectedCheck: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onboardingColors.iconCircle,
  },
  connectedText: {
    fontFamily: fonts.heading.bold,
    fontSize: 16,
    color: onboardingColors.heading,
    textAlign: 'center',
  },
  button: {
    marginTop: 22,
  },
  laterNote: {
    marginTop: 10,
    fontFamily: fonts.body.regular,
    fontSize: 12,
    textAlign: 'center',
    color: onboardingColors.bodyText,
  },
  pressed: {
    opacity: 0.7,
  },
});
