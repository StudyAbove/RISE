import { StyleSheet } from 'react-native';

import { colors, statusColors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';

const CIRCLE_SIZE = 30;

// Sizes follow the rows on the Figma "Break Types" card.
export const styles = StyleSheet.create({
  row: {
    minHeight: 45,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    backgroundColor: colors.mistGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 20,
    height: 20,
    tintColor: colors.deepOlive,
  },
  label: {
    flex: 1,
    fontFamily: fonts.body.medium,
    fontSize: 14,
    color: colors.deepOlive,
  },
  track: {
    width: 90,
    height: 6,
    borderRadius: 3,
    backgroundColor: statusColors.progressTrack,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.softSage,
  },
  value: {
    width: 26,
    ...textStyles.caption,
    color: colors.deepOlive,
    textAlign: 'right',
  },
});
