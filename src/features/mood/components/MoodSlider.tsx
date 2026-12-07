import { useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';

import { styles } from './MoodSlider.styles';

const MIN = 1;
const MAX = 5;

interface MoodSliderProps {
  /** Read out by VoiceOver, e.g. "Stressed". */
  label: string;
  /** 1 to 5, or undefined before the student picks one. */
  value: number | undefined;
  onChange: (value: number) => void;
  /** True while the student drags, so a carousel around it can stop swiping. */
  onSlidingChange?: (sliding: boolean) => void;
}

function clamp(value: number) {
  return Math.min(MAX, Math.max(MIN, value));
}

/**
 * A 1–5 slider for the mood check-in (#63). Tap or drag along the track; it
 * snaps to whole steps. VoiceOver users swipe up or down to change it.
 */
export function MoodSlider({ label, value, onChange, onSlidingChange }: MoodSliderProps) {
  const [width, setWidth] = useState(0);

  function pick(event: GestureResponderEvent) {
    if (!width) return;

    const step = clamp(Math.round((event.nativeEvent.locationX / width) * (MAX - MIN)) + MIN);
    if (step !== value) onChange(step);
  }

  // Where the filled part ends and the thumb sits, from 0 to 100%.
  const position = value === undefined ? 0 : ((value - MIN) / (MAX - MIN)) * 100;

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{
        min: MIN,
        max: MAX,
        now: value,
        text: value === undefined ? 'Not set' : `${value} of ${MAX}`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (value === undefined) onChange(MIN);
        else if (actionName === 'increment') onChange(clamp(value + 1));
        else if (actionName === 'decrement') onChange(clamp(value - 1));
      }}
      onLayout={({ nativeEvent: { layout } }) => setWidth(layout.width)}
      // Keeps the drag instead of letting Home's scroll take it over.
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => {
        onSlidingChange?.(true);
        pick(event);
      }}
      onResponderMove={pick}
      onResponderRelease={() => onSlidingChange?.(false)}
      onResponderTerminate={() => onSlidingChange?.(false)}
      style={styles.touchArea}
    >
      <View pointerEvents="none" style={styles.track}>
        <View style={[styles.fill, { width: `${position}%` }]} />
      </View>

      {value !== undefined && (
        <View pointerEvents="none" style={[styles.thumb, { left: `${position}%` }]} />
      )}
    </View>
  );
}
