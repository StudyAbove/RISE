import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  LayoutAnimation,
  ScrollView,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { styles } from './LoopingCarousel.styles';

interface LoopingCarouselProps {
  children: ReactNode;
  /** The page's side padding, so each card lines up with the rest of the page. */
  gutter?: number;
  /** Turned off while the student drags something inside a card, like a slider. */
  scrollEnabled?: boolean;
}

/**
 * Cards side by side that the student swipes through, one at a time. It loops:
 * past the last card comes the first again, and before the first the last.
 *
 * To loop, a copy of the last card sits before the first and a copy of the
 * first after the last. Landing on a copy jumps, without animating, to the real
 * card it copies, so the swipe never reaches an end. Pass shared state into the
 * cards (not state kept inside them) so a copy always looks like the real one.
 * The carousel is as tall as the card in view, and resizes as you swipe.
 */
export function LoopingCarousel({ children, gutter = 20, scrollEnabled = true }: LoopingCarouselProps) {
  const pages = Children.toArray(children);
  const count = pages.length;
  const loops = count > 1;

  const scrollRef = useRef<ScrollView>(null);
  // Starts at the screen's width so the first card draws right away, then measures.
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth);
  const [pageIndex, setPageIndex] = useState(0);
  const placed = useRef(false);
  // Each card's own height, so a short card isn't stretched to the tallest one.
  const [heights, setHeights] = useState<number[]>([]);
  const height = heights[pageIndex];

  const handleCardLayout = (index: number, { nativeEvent }: LayoutChangeEvent) => {
    const next = nativeEvent.layout.height;
    setHeights((current) => {
      if (Math.abs((current[index] ?? 0) - next) < 0.5) return current;
      const updated = [...current];
      updated[index] = next;
      return updated;
    });
  };

  // Where a real card sits, counting the copy at the start.
  const offsetOf = (index: number, pageWidth = width) => (loops ? index + 1 : index) * pageWidth;

  // A card was added or removed (e.g. Home's tasks finished loading): go back
  // to the first card, now that the copies and offsets have moved.
  useEffect(() => {
    setPageIndex(0);
    setHeights([]);
    scrollRef.current?.scrollTo({ x: loops ? width : 0, animated: false });
    // Only when the number of cards changes, not on every swipe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const next = nativeEvent.layout.width;
    if (placed.current && Math.abs(next - width) < 0.5) return;

    placed.current = true;
    setWidth(next);
    scrollRef.current?.scrollTo({ x: offsetOf(pageIndex, next), animated: false });
  };

  // Follows the card mostly in view, so the dots change half way through a swipe.
  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const slot = Math.round(nativeEvent.contentOffset.x / width);
    const index = loops ? (slot - 1 + count) % count : Math.min(count - 1, Math.max(0, slot));
    if (index === pageIndex) return;
    // Grows or shrinks to the next card smoothly, moving what's below with it.
    if (heights[index] !== heights[pageIndex]) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setPageIndex(index);
  };

  // Landed on a copy: jump to the real card so the next swipe keeps going.
  const handleScrollEnd = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!loops || width <= 0) return;
    const slot = Math.round(nativeEvent.contentOffset.x / width);

    if (slot === 0) scrollRef.current?.scrollTo({ x: offsetOf(count - 1), animated: false });
    else if (slot === count + 1) scrollRef.current?.scrollTo({ x: offsetOf(0), animated: false });
  };

  const slides = loops
    ? [
        { key: 'copy-of-last', page: pages[count - 1], index: count - 1, copy: true },
        ...pages.map((page, index) => ({ key: `page-${index}`, page, index, copy: false })),
        { key: 'copy-of-first', page: pages[0], index: 0, copy: true },
      ]
    : pages.map((page, index) => ({ key: `page-${index}`, page, index, copy: false }));

  return (
    <View style={{ marginHorizontal: -gutter }}>
      <ScrollView
        ref={scrollRef}
        testID="looping-carousel"
        horizontal
        pagingEnabled
        scrollEnabled={scrollEnabled && loops}
        // As tall as the card in view, once it's measured.
        style={height === undefined ? undefined : { height }}
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: offsetOf(0), y: 0 }}
        onLayout={handleLayout}
        onScroll={handleScroll}
        onMomentumScrollEnd={handleScrollEnd}
        scrollEventThrottle={32}
      >
        {slides.map(({ key, page, index, copy }) => (
          <View
            key={key}
            // VoiceOver reads each card once, so it skips the copies.
            accessibilityElementsHidden={copy}
            importantForAccessibility={copy ? 'no-hide-descendants' : 'auto'}
            style={[styles.slide, { width, paddingHorizontal: gutter }]}
          >
            {/* Measures the real cards; a copy is the same height as its card. */}
            <View onLayout={copy ? undefined : (event) => handleCardLayout(index, event)}>
              {page}
            </View>
          </View>
        ))}
      </ScrollView>

      {loops && (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {pages.map((_, index) => (
            <View
              key={index}
              testID={index === pageIndex ? 'carousel-dot-active' : 'carousel-dot'}
              style={[styles.dot, index === pageIndex && styles.dotActive]}
            />
          ))}
        </View>
      )}
    </View>
  );
}
