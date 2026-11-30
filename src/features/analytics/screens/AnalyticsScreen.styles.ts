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
});
