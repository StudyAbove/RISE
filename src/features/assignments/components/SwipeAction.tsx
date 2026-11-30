import { useRef, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, Text, View } from 'react-native';

import CheckIcon from '../../../../assets/icons/calendar/check.svg';
import UndoIcon from '../../../../assets/icons/reverse-left.svg';
import { REVEAL_WIDTH, styles } from './SwipeAction.styles';

// Swiping past this share of the row's width acts without a tap.
const FULL_SWIPE_RATIO = 0.55;

// Icons are Untitled UI, like the rest of the app's icons.
const ACTIONS = {
  done: { label: 'Done', Icon: CheckIcon, direction: 1 },
  undo: { label: 'Undo', Icon: UndoIcon, direction: -1 },
} as const;

type Props = {
  /** "done" swipes right to mark it done (#199); "undo" swipes left to reopen it. */
  action: keyof typeof ACTIONS;
  /** Saves the change. Throw to slide the row back, e.g. when offline. */
  onAction: () => Promise<void>;
  children: ReactNode;
};

/**
 * Swipe a List card to mark it done or undo that, like Mail: a short swipe
 * shows the button, a full swipe does it right away.
 */
export function SwipeAction({ action, onAction, children }: Props) {
  const { label, Icon, direction } = ACTIONS[action];
  const translateX = useRef(new Animated.Value(0)).current;
  const width = useRef(0);
  // How far open the row rests: 0 closed, REVEAL_WIDTH with its button showing.
  const restingOpen = useRef(0);
  const acting = useRef(false);

  const slideTo = (open: number, onEnd?: () => void) => {
    restingOpen.current = open;
    Animated.timing(translateX, {
      toValue: open * direction,
      duration: 180,
      useNativeDriver: true,
    }).start(() => onEnd?.());
  };

  const act = () => {
    if (acting.current) return;
    acting.current = true;

    // Slide off screen first; the list moves the card once it's saved.
    slideTo(width.current, () => {
      onAction().catch(() => {
        acting.current = false;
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
        // Never slide the wrong way.
        const open = Math.max(0, restingOpen.current + gesture.dx * direction);
        translateX.setValue(open * direction);
      },
      onPanResponderRelease: (_, gesture) => {
        const open = restingOpen.current + gesture.dx * direction;

        if (open > width.current * FULL_SWIPE_RATIO) act();
        else if (open > REVEAL_WIDTH / 2) slideTo(REVEAL_WIDTH);
        else slideTo(0);
      },
      onPanResponderTerminate: () => slideTo(restingOpen.current),
    }),
  ).current;

  return (
    <View onLayout={(event) => (width.current = event.nativeEvent.layout.width)}>
      {/* Screen readers use the card's own action instead. */}
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.background,
          direction === 1 ? styles.right : styles.left,
          styles[action],
          // Hidden at rest, so no color peeks around the card's corners.
          {
            opacity: translateX.interpolate({
              inputRange: [-1, 0, 1],
              outputRange: [1, 0, 1],
              extrapolate: 'clamp',
            }),
          },
        ]}
      >
        <Pressable onPress={act} style={styles.button}>
          <Icon width={18} height={18} />
          <Text style={styles.buttonText}>{label}</Text>
        </Pressable>
      </Animated.View>

      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}
