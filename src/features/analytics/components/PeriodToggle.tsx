import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';
import { ANALYTICS_PERIODS, type AnalyticsPeriod } from '../utils/analyticsPeriods';

/** Week / Month / Total at the top of Analytics, from the Figma "Analytics Overview" (#29). */
export function PeriodToggle({
  value,
  onChange,
  style,
}: {
  value: AnalyticsPeriod;
  onChange: (period: AnalyticsPeriod) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View accessibilityRole="tablist" style={[styles.track, style]}>
      {ANALYTICS_PERIODS.map(({ key, label }) => {
        const selected = key === value;

        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(key)}
            style={[styles.option, selected && styles.selectedOption]}
          >
            <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  option: {
    flex: 1,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  selectedOption: {
    backgroundColor: colors.butterYellow,
  },
  label: {
    fontFamily: fonts.body.regular,
    fontSize: 15,
    color: colors.mutedGrayGreen,
  },
  selectedLabel: {
    fontFamily: fonts.body.medium,
    color: colors.deepOlive,
  },
});
