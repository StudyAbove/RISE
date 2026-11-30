import { StyleSheet } from 'react-native';

import { analyticsColors, colors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.warmCream,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 36,
    gap: 16,
  },
  header: {
    minHeight: 56,
    justifyContent: 'center',
    marginBottom: 12,
  },
  backButtonContainer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  title: {
    ...textStyles.screenHeading,
    color: colors.deepOlive,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 2,
    fontFamily: fonts.body.regular,
    fontSize: 13,
    color: colors.mutedGrayGreen,
    textAlign: 'center',
  },
  averageCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: analyticsColors.iconCircle,
  },
  averageText: {
    flex: 1,
    gap: 2,
  },
  averageLabel: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  averageValue: {
    fontFamily: fonts.heading.bold,
    fontSize: 24,
    color: colors.deepOlive,
  },
  averageChange: {
    fontFamily: fonts.body.regular,
  },
  insightCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: analyticsColors.insightBackground,
  },
  insightIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mistGreen,
  },
  insightText: {
    flex: 1,
    gap: 6,
  },
  insightTitle: {
    fontFamily: fonts.heading.bold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  insightBody: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.mutedGrayGreen,
  },
});
