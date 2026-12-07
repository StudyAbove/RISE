import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';
import { textStyles } from '../../../theme/typography';

type Props = {
  description: string | null;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
};

const PREVIEW_LINES = 5;

/** Emphasize existing headings without rewriting the instructions. */
function isHeading(line: string): boolean {
  const text = line.trim();

  return (
    text.length > 0 &&
    text.length <= 80 &&
    (
      text.endsWith(':') ||
      /^(overview|instructions|requirements|submission|important|resources|objectives|deliverables|grading| rubric|notes|guidelines)$/i.test(
        text,
      )
    )
  );
}

/**
 * Preserve the original wording, order, bullets, and line breaks.
 * Formatting changes presentation only; no summary is generated.
 */
export function AssignmentDescription({
  description,
  expanded,
  onExpandedChange,
}: Props) {
  const [measurement, setMeasurement] = useState({
    text: '',
    hasMoreLines: false,
  });

  const descriptionText =
    description?.trim() || 'No description provided';

  const hasMoreLines =
    measurement.text === descriptionText && measurement.hasMoreLines;

  function renderInstructions() {
    return descriptionText.split('\n').map((line, index) => (
      <Text key={index} style={isHeading(line) ? styles.heading : undefined}>
        {index > 0 ? '\n' : ''}
        {line}
      </Text>
    ));
  }

  return (
    <View style={styles.container}>
      <View>
        {/* Measure the same formatted text without announcing it twice. */}
        <Text
          style={[styles.description, styles.measurement]}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          onTextLayout={({ nativeEvent }) => {
            const nextHasMoreLines =
              nativeEvent.lines.length > PREVIEW_LINES;

            setMeasurement((previous) =>
              previous.text === descriptionText &&
              previous.hasMoreLines === nextHasMoreLines
                ? previous
                : {
                    text: descriptionText,
                    hasMoreLines: nextHasMoreLines,
                  },
            );
          }}
        >
          {renderInstructions()}
        </Text>

        <Text
          style={styles.description}
          numberOfLines={expanded ? undefined : PREVIEW_LINES}
          ellipsizeMode="tail"
          selectable={expanded}
        >
          {renderInstructions()}
        </Text>
      </View>

      {hasMoreLines && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            expanded
              ? 'Show less assignment description'
              : 'Read full assignment description'
          }
          accessibilityState={{ expanded }}
          onPress={() => onExpandedChange(!expanded)}
          style={({ pressed }) => [
            styles.toggleButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.toggleText}>
            {expanded ? 'Show less' : 'Show more'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
  },
  description: {
    ...textStyles.body,
    fontSize: 14,
    lineHeight: 23,
    color: colors.deepOlive,
  },
  heading: {
    ...textStyles.sectionTitle,
    fontSize: 14,
    lineHeight: 23,
    color: colors.deepOlive,
  },
  measurement: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: 0,
  },
  toggleButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
    marginTop: 4,
  },
  toggleText: {
    ...textStyles.link,
    color: colors.eucalyptus,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.7,
  },
});