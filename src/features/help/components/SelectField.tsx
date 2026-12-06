import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import ChevronDownIcon from '../../../../assets/icons/calendar/dropdown-chevron-down.svg';
import ChevronUpIcon from '../../../../assets/icons/calendar/dropdown-chevron-up.svg';
import { colors } from '../../../theme/colors';
import { styles } from './SelectField.styles';

export type SelectOption<Value extends string> = {
  value: Value;
  /** The main line, e.g. "CECS 323". */
  label: string;
  /** A second, smaller line, e.g. the class name or "Due Fri, Nov 13". */
  description?: string;
  /** Shows the description in red, e.g. for work due very soon. */
  urgent?: boolean;
  /** A color dot before the label, e.g. the class's color. */
  accent?: string;
};

type SelectFieldProps<Value extends string> = {
  /** Shown above the box and read by VoiceOver, e.g. "Class". */
  label: string;
  placeholder: string;
  options: SelectOption<Value>[];
  selectedValue: Value | null;
  open: boolean;
  /** The screen decides what's open, so only one list is open at a time. */
  onToggle: () => void;
  onSelect: (value: Value) => void;
  disabled?: boolean;
};

function CheckIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M20 6L9 17L4 12" stroke={colors.eucalyptus} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** "CECS 323, Database Fundamentals" for VoiceOver. */
function spokenLabel(option: SelectOption<string>) {
  return option.description ? `${option.label}, ${option.description}` : option.label;
}

/**
 * A labeled dropdown on the help screens, e.g. "Select a class". Each choice
 * can show the class's color and a second line like its name or due date,
 * and the open list sits in a soft card right under the box.
 */
export function SelectField<Value extends string>({
  label,
  placeholder,
  options,
  selectedValue,
  open,
  onToggle,
  onSelect,
  disabled = false,
}: SelectFieldProps<Value>) {
  const selected = options.find((option) => option.value === selectedValue);
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;

  return (
    <View>
      <Text style={styles.label}>{label}</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${selected?.label ?? placeholder}`}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.box,
          open && styles.boxOpen,
          disabled && styles.boxDisabled,
          pressed && styles.pressed,
        ]}
      >
        {selected?.accent && <View style={[styles.dot, { backgroundColor: selected.accent }]} />}
        <Text numberOfLines={1} style={[styles.value, !selected && styles.placeholder]}>
          {selected?.label ?? placeholder}
        </Text>
        <View style={[styles.chevron, open && styles.chevronOpen]}>
          <Chevron width={10.6} height={6.1} />
        </View>
      </Pressable>

      {open && (
        <View style={styles.panel}>
          <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {options.map((option) => {
              const isSelected = option.value === selectedValue;

              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityLabel={spokenLabel(option)}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => onSelect(option.value)}
                  style={({ pressed }) => [styles.option, isSelected && styles.optionSelected, pressed && styles.pressed]}
                >
                  {option.accent && <View style={[styles.dot, { backgroundColor: option.accent }]} />}
                  <View style={styles.optionText}>
                    <Text numberOfLines={1} style={styles.optionLabel}>
                      {option.label}
                    </Text>
                    {option.description && (
                      <Text numberOfLines={1} style={[styles.optionDescription, option.urgent && styles.urgent]}>
                        {option.description}
                      </Text>
                    )}
                  </View>
                  {isSelected && <CheckIcon />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
