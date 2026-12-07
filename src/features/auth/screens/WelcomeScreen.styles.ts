import { StyleSheet } from 'react-native';

import { colors, onboardingColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

export const styles = StyleSheet.create({
  tagline: {
    textAlign: 'center',
    fontFamily: fonts.body.semiBold,
    fontSize: 12,
    letterSpacing: 2.4,
    color: colors.eucalyptus,
  },

  title: {
    marginTop: 10,
    fontFamily: fonts.heading.bold,
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
    color: colors.deepOlive,
  },

  subtitle: {
    maxWidth: 282,
    marginTop: 10,
    alignSelf: 'center',
    fontFamily: fonts.body.regular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    color: onboardingColors.bodyText,
  },

  buttonSection: {
    marginTop: 28,
    gap: 12,
  },

  createAccountButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.eucalyptus,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },

  createAccountButtonText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 16,
    color: colors.softWhite,
  },

  loginButton: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.eucalyptus,
    backgroundColor: colors.warmCream,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loginButtonText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 16,
    color: colors.deepOlive,
  },

  buttonPressed: {
    opacity: 0.82,
  },
});
