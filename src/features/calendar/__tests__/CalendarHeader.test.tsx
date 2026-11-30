import { fireEvent, render, screen } from '@testing-library/react-native';

import { CalendarHeader } from '../components/CalendarHeader';

const mockSky = jest.fn();

jest.mock('../../home/components/HomeSkyBackdrop', () => ({
  HomeSkyBackdrop: (props: { bottom: number; timeOfDay: string }) => {
    mockSky(props);
    return null;
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../../../hooks/useCurrentDate', () => ({
  // 8 PM, so the night sky.
  useCurrentDate: () => new Date(2026, 10, 9, 20, 0),
}));

function Header() {
  return (
    <CalendarHeader
      title="November 2026"
      previousLabel="Previous month"
      nextLabel="Next month"
      onPrevious={jest.fn()}
      onNext={jest.fn()}
      onAddEvent={jest.fn()}
      onOpenFilters={jest.fn()}
      onOpenSearch={jest.fn()}
    />
  );
}

describe('CalendarHeader', () => {
  beforeEach(() => {
    mockSky.mockClear();
  });

  it('shows the same time-of-day sky as the other tabs, at the same height', async () => {
    await render(<Header />);

    // Drawn once the header has a position to line the hills up with.
    expect(mockSky).not.toHaveBeenCalled();

    // Pretends the room for the title and subtitle was laid out like on the
    // other tabs: 72pt down (the 44pt top row plus 28pt), 48pt tall. The sky
    // then ends 8pt under it, like TabPageHeader's.
    const textArea = screen.getByRole('header', { name: 'November 2026' }).parent!.parent!;
    await fireEvent(textArea, 'layout', { nativeEvent: { layout: { x: 0, y: 72, width: 360, height: 48 } } });

    expect(mockSky).toHaveBeenLastCalledWith({ timeOfDay: 'night', bottom: 128 });
  });

  it("keeps the text that only takes up space away from VoiceOver", async () => {
    await render(<Header />);

    expect(screen.queryByText('Calendar')).toBeNull();
    expect(screen.getAllByText('Calendar', { includeHiddenElements: true })).toHaveLength(2);
  });
});
