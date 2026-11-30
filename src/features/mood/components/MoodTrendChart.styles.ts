import { StyleSheet } from 'react-native';

import { colors, homeColors } from '../../../theme/colors';
import { textStyles } from '../../../theme/typography';

/** From the Low line to the High line, as tall as Figma's chart. */
export const PLOT_HEIGHT = 102;
/** The small chart on the Analytics overview. */
export const COMPACT_PLOT_HEIGHT = 40;
/** Room above and below the lines so dots on them aren't cut off. */
export const PLOT_PADDING = 5;
/** Space between the chart's edges and the first and last dots. */
export const PLOT_INSET = 10;
export const DOT_RADIUS = 3.5;
/** Width each label under the chart can take, centered on its dot. */
export const X_LABEL_WIDTH = 44;

// Sizes follow the Figma "Mood trends" card on "Analytics - Mood & Breaks".
export const styles = StyleSheet.create({
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 4,
    marginBottom: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 12,
    height: 4,
    borderRadius: 2,
  },
  legendLabel: {
    ...textStyles.caption,
    color: colors.deepOlive,
  },
  row: {
    flexDirection: 'row',
  },
  yAxis: {
    width: 42,
  },
  yLabel: {
    position: 'absolute',
    left: 0,
    ...textStyles.tinyLabel,
    fontSize: 9,
    lineHeight: 12,
    color: colors.mutedGrayGreen,
  },
  plot: {
    flex: 1,
  },
  xAxis: {
    height: 18,
    marginTop: 4,
  },
  xLabel: {
    position: 'absolute',
    top: 0,
    width: X_LABEL_WIDTH,
    ...textStyles.tinyLabel,
    fontSize: 9,
    color: colors.mutedGrayGreen,
    textAlign: 'center',
  },
  empty: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  emptyText: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
    textAlign: 'center',
    backgroundColor: colors.softWhite,
    paddingHorizontal: 6,
  },
});

export const chartColors = {
  grid: colors.mistGreen,
  readiness: colors.eucalyptus,
  // Darker than Figma's light yellow line so it stands apart from the green.
  strain: homeColors.helpGold,
};
