import { Pressable, ScrollView, Text } from 'react-native';

import { OPTION_LIST_MAX_HEIGHT, OPTION_LIST_PADDING, OPTION_ROW_HEIGHT, styles } from './OptionList.styles';

export interface Option<Value> {
  value: Value;
  label: string;
}

interface OptionListProps<Value> {
  options: Option<Value>[];
  selectedValue: Value | null;
  onSelect: (value: Value) => void;
  /** The option to scroll to when the list opens if nothing is chosen yet, e.g. the current hour. */
  initialValue?: Value;
  /** The "Selected" tag; narrow lists (Start / End) hide it and rely on the highlight. */
  showSelectedTag?: boolean;
}

/**
 * The scrollable list inside the Time and Reminder dropdowns (Figma "Time
 * Picker", open state). The chosen option uses the selected "Time Slot" look.
 */
export function OptionList<Value extends string | number>({
  options,
  selectedValue,
  onSelect,
  initialValue,
  showSelectedTag = true,
}: OptionListProps<Value>) {
  // Opens scrolled so the chosen option, or the starting suggestion, is at the
  // top, but never past the end: a short list always shows every option.
  const scrollTarget = selectedValue ?? initialValue;
  const scrollIndex = Math.max(0, options.findIndex((option) => option.value === scrollTarget));
  const contentHeight = options.length * OPTION_ROW_HEIGHT + OPTION_LIST_PADDING * 2;
  const maxOffset = Math.max(0, contentHeight - OPTION_LIST_MAX_HEIGHT);
  const offset = Math.min(scrollIndex * OPTION_ROW_HEIGHT, maxOffset);

  return (
    <ScrollView
      testID="option-list"
      style={styles.list}
      contentContainerStyle={styles.content}
      contentOffset={{ x: 0, y: offset }}
      nestedScrollEnabled
    >
      {options.map((option) => {
        const isSelected = option.value === selectedValue;

        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(option.value)}
            style={[styles.option, isSelected && styles.selectedOption]}
          >
            <Text style={[styles.optionText, isSelected && styles.selectedText]}>{option.label}</Text>
            {isSelected && showSelectedTag && <Text style={styles.selectedTag}>Selected</Text>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
