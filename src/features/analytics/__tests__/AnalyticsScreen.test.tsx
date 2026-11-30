import { render, screen } from '@testing-library/react-native';

import { AnalyticsScreen } from '../screens/AnalyticsScreen';

// Run focus effects once, as if the tab were opened.
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  // For the Mood trends card (#52).
  useNavigation: () => ({ navigate: jest.fn() }),
}));

jest.mock('../../../repositories/moodCheckInsRepository', () => ({
  ...jest.requireActual('../../../repositories/moodCheckInsRepository'),
  getCheckIns: async () => [],
}));

jest.mock('../../../components/TabScreenScrollView', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { TabScreenScrollView: ({ children }: { children: unknown }) => createElement(View, null, children) };
});

jest.mock('../../../components/TabPageHeader', () => ({ TabPageHeader: () => null }));

const mockFetchAssignments = jest.fn();
jest.mock('../../../repositories/assignmentsRepository', () => ({
  fetchAssignments: () => mockFetchAssignments(),
}));

const mockGetTotalStudySeconds = jest.fn();
jest.mock('../../../repositories/studySessionsRepository', () => ({
  getTotalStudySeconds: (since?: Date) => mockGetTotalStudySeconds(since),
}));

const mockLoadAnalyticsDisabled = jest.fn();
const mockFetchAnalyticsDisabled = jest.fn();
jest.mock('../../settings/services/analyticsPreferenceService', () => ({
  loadAnalyticsDisabled: () => mockLoadAnalyticsDisabled(),
  fetchAnalyticsDisabled: () => mockFetchAnalyticsDisabled(),
}));

const OFF_MESSAGE =
  'Analytics are off. If you want to track your study time, mood trends, and break breakdowns, go to settings';

beforeEach(() => {
  mockLoadAnalyticsDisabled.mockResolvedValue(false);
  mockFetchAnalyticsDisabled.mockResolvedValue(false);
  // Sunday, November 15, 2026; the week began Monday, November 9.
  jest.useFakeTimers({ now: new Date(2026, 10, 15, 18, 0) });
  mockGetTotalStudySeconds.mockReset();
  mockGetTotalStudySeconds.mockResolvedValue(0);
  mockFetchAssignments.mockReset();
  mockFetchAssignments.mockResolvedValue([]);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('AnalyticsScreen: time spent studying (#49, AC3)', () => {
  it("shows this week's recorded study time, from Monday", async () => {
    mockGetTotalStudySeconds.mockResolvedValue(12 * 3600 + 30 * 60);
    await render(<AnalyticsScreen />);

    expect(await screen.findByText('12h 30m')).toBeOnTheScreen();
    expect(screen.getByText('Time spent studying this week')).toBeOnTheScreen();
    expect(mockGetTotalStudySeconds).toHaveBeenCalledWith(new Date(2026, 10, 9));
  });

  it('shows 0m with nothing recorded', async () => {
    mockGetTotalStudySeconds.mockResolvedValue(0);
    await render(<AnalyticsScreen />);

    expect(await screen.findByText('0m')).toBeOnTheScreen();
  });

  it('shows a dash when the time cannot load', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockGetTotalStudySeconds.mockRejectedValue(new Error('offline'));
    await render(<AnalyticsScreen />);

    expect(await screen.findByLabelText('Time spent studying this week, not available')).toBeOnTheScreen();
  });
});

describe('AnalyticsScreen: Analytics turned off in Settings', () => {
  it('says Analytics are off instead of showing progress', async () => {
    mockLoadAnalyticsDisabled.mockResolvedValue(true);
    mockFetchAnalyticsDisabled.mockResolvedValue(true);
    await render(<AnalyticsScreen />);

    expect(await screen.findByText(OFF_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByText('Time spent studying this week')).toBeNull();
    expect(mockGetTotalStudySeconds).not.toHaveBeenCalled();
  });

  it('shows progress again once the profile says Analytics is back on', async () => {
    mockLoadAnalyticsDisabled.mockResolvedValue(true);
    mockFetchAnalyticsDisabled.mockResolvedValue(false);
    mockGetTotalStudySeconds.mockResolvedValue(3600);
    await render(<AnalyticsScreen />);

    expect(await screen.findByText('1h')).toBeOnTheScreen();
    expect(screen.queryByText(OFF_MESSAGE)).toBeNull();
  });

  it('hides progress once the profile says Analytics was turned off elsewhere', async () => {
    mockFetchAnalyticsDisabled.mockResolvedValue(true);
    mockGetTotalStudySeconds.mockResolvedValue(3600);
    await render(<AnalyticsScreen />);

    expect(await screen.findByText(OFF_MESSAGE)).toBeOnTheScreen();
  });
});

describe('AnalyticsScreen: mood trends (#52)', () => {
  it('shows the Mood trends card', async () => {
    mockGetTotalStudySeconds.mockResolvedValue(0);
    await render(<AnalyticsScreen />);

    expect(
      await screen.findByRole('button', {
        name: 'Mood trends. Mood trend: no check-ins this week.',
      }),
    ).toBeOnTheScreen();
  });
});

describe('AnalyticsScreen: assignments completed (#28)', () => {
  const done = (day: number, dueDay: number) => ({
    completed: true,
    completedAt: new Date(2026, 10, day, 12),
    dueAt: new Date(2026, 10, dueDay, 23, 59),
  });

  it('counts the assignments finished on time this week (AC 1)', async () => {
    mockFetchAssignments.mockResolvedValue([
      done(10, 11),
      done(12, 12),
      // Late: doesn't count.
      done(14, 13),
      // Last week: doesn't count.
      done(6, 7),
    ]);
    await render(<AnalyticsScreen />);

    expect(await screen.findByLabelText('2 assignments completed this week')).toBeOnTheScreen();
  });

  it('says "assignment" for one', async () => {
    mockFetchAssignments.mockResolvedValue([done(10, 11)]);
    await render(<AnalyticsScreen />);

    expect(await screen.findByText('Assignment completed this week', { includeHiddenElements: true })).toBeTruthy();
  });

  it('shows a dash when assignments cannot load', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockFetchAssignments.mockRejectedValue(new Error('offline'));
    await render(<AnalyticsScreen />);

    expect(await screen.findByLabelText('Assignments completed this week, not available')).toBeOnTheScreen();
  });
});
