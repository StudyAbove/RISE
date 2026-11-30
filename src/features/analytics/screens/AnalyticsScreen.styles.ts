import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// Same side and bottom spacing as Study Plan and List.
export const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingBottom: 36,
  },
  periodToggle: {
    marginTop: 25,
  },
  periodLabel: {
    marginTop: 14,
    marginBottom: 10,
    fontFamily: fonts.body.regular,
    fontSize: 13,
    color: colors.mutedGrayGreen,
  },
  cards: {
    gap: 24,
  },
  // Shown in place of the charts while Analytics is off in Settings.
  offMessage: {
    marginTop: 18,
    fontFamily: fonts.body.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.deepOlive,
    textAlign: 'center',
  },
});
