import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import type { Assignment } from '../../../repositories/assignmentsRepository';
import { colors } from '../../../theme/colors';
import { textStyles } from '../../../theme/typography';

/** Use IDs so classes with similar names remain separate. */
export function assignmentClassKey(assignment: Assignment): string {
  return assignment.courseId
    ? `id:${assignment.courseId}`
    : JSON.stringify([
        assignment.courseCode ?? '',
        assignment.courseName ?? '',
      ]);
}

type Props = {
  assignments: Assignment[];
  /** null means all classes, including newly synced classes. */
  selectedKeys: string[] | null;
  onChange: (keys: string[] | null) => void;
};

export function AssignmentClassFilter({
  assignments,
  selectedKeys,
  onChange,
}: Props) {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);

  const classes = Array.from(
    new Map(
      assignments.map((assignment) => [
        assignmentClassKey(assignment),
        {
          key: assignmentClassKey(assignment),
          label:
            assignment.courseCode ||
            assignment.courseName ||
            'Other assignments',
          name: assignment.courseName,
          color: assignment.courseColor,
        },
      ]),
    ).values(),
  ).sort((a, b) => a.label.localeCompare(b.label));

  const allKeys = classes.map((course) => course.key);
  const selectedCount = classes.filter((course) =>
    selectedKeys?.includes(course.key),
  ).length;
  const allSelected = allKeys.every((key) => draft.includes(key));

  function openFilter() {
    setDraft(selectedKeys === null ? allKeys : [...selectedKeys]);
    setVisible(true);
  }

  function toggleClass(key: string) {
    setDraft((current) =>
      current.includes(key)
        ? current.filter((selected) => selected !== key)
        : [...current, key],
    );
  }

  function applyFilter() {
    const validKeys = allKeys.filter((key) => draft.includes(key));
    if (validKeys.length === 0) return;

    onChange(validKeys.length === allKeys.length ? null : validKeys);
    setVisible(false);
  }

  return (
    <>
      <View style={styles.toolbar}>
        <Text style={styles.caption} accessibilityLiveRegion="polite">
          {selectedKeys === null
            ? 'All classes'
            : `${selectedCount} ${
                selectedCount === 1 ? 'class' : 'classes'
              } selected`}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filter assignments by class"
          accessibilityHint="Choose one or more classes"
          accessibilityState={{ expanded: visible }}
          onPress={openFilter}
          style={({ pressed }) => [
            styles.filterButton,
            pressed && styles.pressed,
          ]}
        >
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path
              d="M3 7h18M3 17h18"
              stroke={colors.deepOlive}
              strokeWidth={2}
            />
            <Circle
              cx={8}
              cy={7}
              r={3}
              fill={colors.softWhite}
              stroke={colors.deepOlive}
              strokeWidth={2}
            />
            <Circle
              cx={16}
              cy={17}
              r={3}
              fill={colors.softWhite}
              stroke={colors.deepOlive}
              strokeWidth={2}
            />
          </Svg>
          <Text style={styles.buttonText}>Filter</Text>
          {selectedKeys !== null && (
            <Text style={styles.badge}>{selectedCount}</Text>
          )}
        </Pressable>
      </View>

      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.modal}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessible={false}
            onPress={() => setVisible(false)}
          />

          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            <View style={styles.toolbar}>
              <Text accessibilityRole="header" style={styles.title}>
                Filter by class
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close class filter"
                onPress={() => setVisible(false)}
                style={styles.closeButton}
              >
                <Text style={styles.buttonText}>Close</Text>
              </Pressable>
            </View>

            <Text style={styles.caption}>
              Choose one or more classes.
            </Text>

            <ScrollView style={styles.options}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="All classes"
                accessibilityState={{ checked: allSelected }}
                onPress={() => setDraft(allSelected ? [] : allKeys)}
                style={styles.option}
              >
                <Text style={styles.optionLabel}>All classes</Text>
                <Text style={styles.checkbox}>
                  {allSelected ? '☑' : '☐'}
                </Text>
              </Pressable>

              {classes.map((course) => {
                const checked = draft.includes(course.key);

                return (
                  <Pressable
                    key={course.key}
                    accessibilityRole="checkbox"
                    accessibilityLabel={
                      course.name && course.name !== course.label
                        ? `${course.label}, ${course.name}`
                        : course.label
                    }
                    accessibilityState={{ checked }}
                    onPress={() => toggleClass(course.key)}
                    style={styles.option}
                  >
                    <View
                      style={[styles.dot, { backgroundColor: course.color }]}
                    />
                    <Text style={styles.optionLabel}>{course.label}</Text>
                    <Text style={styles.checkbox}>
                      {checked ? '☑' : '☐'}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {draft.filter((key) => allKeys.includes(key)).length === 0 && (
              <Text style={styles.caption} accessibilityLiveRegion="polite">
                Select at least one class.
              </Text>
            )}

            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDraft(allKeys)}
                style={styles.resetButton}
              >
                <Text style={styles.buttonText}>Reset</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={!draft.some((key) => allKeys.includes(key))}
                accessibilityState={{
                  disabled: !draft.some((key) => allKeys.includes(key)),
                }}
                onPress={applyFilter}
                style={[
                  styles.applyButton,
                  !draft.some((key) => allKeys.includes(key)) &&
                    styles.pressed,
                ]}
              >
                <Text style={styles.buttonText}>Show assignments</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  caption: {
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
    flexShrink: 1,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  buttonText: {
    ...textStyles.link,
    color: colors.deepOlive,
  },
  badge: {
    ...textStyles.caption,
    color: colors.deepOlive,
    backgroundColor: colors.mistGreen,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  modal: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  sheet: {
    maxHeight: '80%',
    padding: 20,
    gap: 12,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.warmCream,
  },
  title: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
    flexShrink: 1,
  },
  closeButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  options: {
    flexGrow: 0,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.mistGreen,
  },
  optionLabel: {
    ...textStyles.body,
    color: colors.deepOlive,
    flex: 1,
  },
  checkbox: {
    fontSize: 25,
    color: colors.deepOlive,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  resetButton: {
    minHeight: 48,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.eucalyptus,
  },
  applyButton: {
    flex: 1,
    minHeight: 48,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.mistGreen,
  },
  pressed: {
    opacity: 0.6,
  },
});