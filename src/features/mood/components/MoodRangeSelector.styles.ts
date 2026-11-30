import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// From the Figma "Range Selector": a white bar with the choice in a yellow pill.
export const styles = StyleSheet.create({
  container: {
    height: 40,
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  selectedOption: {
    backgroundColor: colors.butterYellow,
  },
  label: {
    fontFamily: fonts.body.regular,
    fontSize: 14,
    color: colors.mutedGrayGreen,
  },
  selectedLabel: {
    fontFamily: fonts.body.medium,
    color: colors.deepOlive,
  },
});
