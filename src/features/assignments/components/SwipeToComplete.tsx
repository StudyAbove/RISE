import { useRef, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, Text, View } from 'react-native';

import { REVEAL_WIDTH, styles } from './SwipeToComplete.styles';

// Swiping past this share of the row's width completes it without a tap.
const FULL_SWIPE_RATIO = 0.55;

type Props = {
  /** Saves the completion. Throw to slide the row back, e.g. when offline. */
  onComplete: () => Promise<void>;
  children: ReactNode;
};

/**
 * Swipe right to mark an assignment done (#199), like Mail: a short swipe
 * shows "Done", a full swipe completes it right away.
 */
export function SwipeToComplete({ onComplete, children }: Props) {
  const translateX = useRef(new Animated.Value(0)).current;
  const width = useRef(0);
  // Where the row rests: 0 closed, REVEAL_WIDTH when "Done" is showing.
  const restingX = useRef(0);
  const completing = useRef(false);

  const slideTo = (toValue: number, onEnd?: () => void) => {
    restingX.current = toValue;
    Animated.timing(translateX, { toValue, duration: 180, useNativeDriver: true }).start(
      () => onEnd?.(),
    );
  };

  const complete = () => {
    if (completing.current) return;
    completing.current = true;

    // Slide off screen first; the list removes the row once it's saved.
    slideTo(width.current, () => {
      onComplete().catch(() => {
        completing.current = false;
        slideTo(0);
      });
    });
  };

  // Created once, so it reads the latest values through refs.
  const panResponder = useRef(
    PanResponder.create({
      // Only take mostly-sideways drags, so scrolling the list still works.
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => translateX.stopAnimation(),
      onPanResponderMove: (_, gesture) => {
        translateX.setValue(Math.max(0, restingX.current + gesture.dx));
      },
      onPanResponderRelease: (_, gesture) => {
        const x = restingX.current + gesture.dx;

        if (x > width.current * FULL_SWIPE_RATIO) complete();
        else if (x > REVEAL_WIDTH / 2) slideTo(REVEAL_WIDTH);
        else slideTo(0);
      },
      onPanResponderTerminate: () => slideTo(restingX.current),
    }),
  ).current;

  return (
    <View onLayout={(event) => (width.current = event.nativeEvent.layout.width)}>
      {/* Screen readers use the card's "Mark done" action instead. */}
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.background,
          // Hidden at rest, so no green peeks around the card's corners.
          { opacity: translateX.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) },
        ]}
      >
        <Pressable onPress={complete} style={styles.doneButton}>
          <Text style={styles.doneText}>✓ Done</Text>
        </Pressable>
      </Animated.View>

      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}
