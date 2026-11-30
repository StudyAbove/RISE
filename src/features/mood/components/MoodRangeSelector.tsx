import { Pressable, Text, View } from 'react-native';

import type { MoodRange } from '../utils/moodTrends';
import { styles } from './MoodRangeSelector.styles';

const RANGES: { range: MoodRange; label: string }[] = [
  { range: 'week', label: 'Week' },
  { range: 'month', label: 'Month' },
  { range: 'allTime', label: 'All Time' },
];

interface MoodRangeSelectorProps {
  selected: MoodRange;
  onSelect: (range: MoodRange) => void;
}

/** The Week / Month / All Time switch from the Figma "Range Selector" (#52). */
export function MoodRangeSelector({ selected, onSelect }: MoodRangeSelectorProps) {
  return (
    <View accessibilityRole="tablist" style={styles.container}>
      {RANGES.map(({ range, label }) => {
        const isSelected = range === selected;

        return (
          <Pressable
            key={range}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(range)}
            style={[styles.option, isSelected && styles.selectedOption]}
          >
            <Text style={[styles.label, isSelected && styles.selectedLabel]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
