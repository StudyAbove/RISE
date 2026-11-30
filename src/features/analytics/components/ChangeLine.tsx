import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, statusColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';
import type { Change } from '../utils/analyticsPeriods';

/**
 * How a number compares with the period before, e.g. "↑ +18% from last week"
 * (#29). Gains are green; drops stay gray so a slow week doesn't look alarming.
 */
export function ChangeLine({
  change,
  showArrow = true,
  upColor = statusColors.positiveGreen,
  style,
}: {
  change: Change;
  showArrow?: boolean;
  upColor?: string;
  style?: TextStyle;
}) {
  const color = change.direction === 'up' ? upColor : colors.mutedGrayGreen;

  return (
    <View style={styles.row}>
      {showArrow && change.direction !== 'same' && (
        // "arrow-up" / "arrow-down" from Untitled UI Icons (MIT License).
        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
          <Path
            d={change.direction === 'up' ? 'M12 19V5M12 5L5 12M12 5L19 12' : 'M12 5V19M12 19L19 12M12 19L5 12'}
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}
      <Text style={[styles.text, { color }, style]}>{change.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  text: {
    flexShrink: 1,
    fontFamily: fonts.body.medium,
    fontSize: 11,
  },
});
