import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, Text } from 'react-native';

import { LoopingCarousel } from '../LoopingCarousel';

const WIDTH = 300;

async function renderCarousel() {
  await render(
    <LoopingCarousel>
      <Text>Forecast</Text>
      <Text>Mood check-in</Text>
    </LoopingCarousel>,
  );
  const scroller = screen.getByTestId('looping-carousel');
  await fireEvent(scroller, 'layout', { nativeEvent: { layout: { width: WIDTH } } });
  return scroller;
}

function scrollEvent(x: number) {
  return { nativeEvent: { contentOffset: { x, y: 0 } } };
}

function activeDot() {
  const dots = screen.getAllByTestId(/^carousel-dot/, { includeHiddenElements: true });
  return dots.findIndex((dot) => dot.props.testID === 'carousel-dot-active');
}

describe('LoopingCarousel', () => {
  it('shows each card once to VoiceOver, hiding the copies used for looping', async () => {
    await renderCarousel();

    expect(screen.getAllByText('Forecast')).toHaveLength(1);
    expect(screen.getAllByText('Mood check-in')).toHaveLength(1);
    // A copy of each sits at the far ends.
    expect(screen.getAllByText('Forecast', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getAllByText('Mood check-in', { includeHiddenElements: true })).toHaveLength(2);
  });

  it('moves the dots with the card in view, and loops past either end', async () => {
    const scroller = await renderCarousel();
    expect(activeDot()).toBe(0);

    // Slots: copy of the last card, Forecast, Mood check-in, copy of the first card.
    await fireEvent.scroll(scroller, scrollEvent(2 * WIDTH));
    expect(activeDot()).toBe(1);

    // Past the last card is the first again.
    await fireEvent.scroll(scroller, scrollEvent(3 * WIDTH));
    expect(activeDot()).toBe(0);

    // Before the first card is the last.
    await fireEvent.scroll(scroller, scrollEvent(0));
    expect(activeDot()).toBe(1);
  });

  it('jumps from a copy to the real card once the swipe settles', async () => {
    const scroller = await renderCarousel();
    const scrollTo = jest.fn();
    // The ScrollView's own scrollTo isn't available in tests.
    jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo);

    await fireEvent(scroller, 'momentumScrollEnd', scrollEvent(3 * WIDTH));
    expect(scrollTo).toHaveBeenLastCalledWith({ x: WIDTH, animated: false });

    await fireEvent(scroller, 'momentumScrollEnd', scrollEvent(0));
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 2 * WIDTH, animated: false });
  });

  it("doesn't loop or show dots for a single card", async () => {
    await render(
      <LoopingCarousel>
        <Text>Forecast</Text>
      </LoopingCarousel>,
    );

    expect(screen.getAllByText('Forecast', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.queryAllByTestId(/^carousel-dot/, { includeHiddenElements: true })).toHaveLength(0);
  });
});
