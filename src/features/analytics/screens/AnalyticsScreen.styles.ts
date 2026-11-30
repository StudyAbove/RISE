import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// Same side and bottom spacing as Study Plan and List.
export const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingBottom: 36,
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
  // Assignments completed and study time, side by side like the Figma.
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
