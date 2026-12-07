import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AnalyticsStackNavigator } from '../navigation/AnalyticsStackNavigator';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../../../components/TabScreenScrollView', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { TabScreenScrollView: ({ children }: { children: unknown }) => createElement(View, null, children) };
});

jest.mock('../../../components/TabPageHeader', () => ({ TabPageHeader: () => null }));

const mockFetchStudySessions = jest.fn();
jest.mock('../../../repositories/studySessionsRepository', () => ({
  fetchStudySessions: () => mockFetchStudySessions(),
}));

const mockFetchCompletionDates = jest.fn();
jest.mock('../../../repositories/assignmentsRepository', () => ({
  fetchCompletionDates: () => mockFetchCompletionDates(),
}));

const mockFetchMoodCheckIns = jest.fn();
jest.mock('../../../repositories/moodCheckInsRepository', () => ({
  getCheckIns: () => mockFetchMoodCheckIns(),
}));

const mockFetchBreakSessions = jest.fn();
jest.mock('../../../repositories/breakSessionsRepository', () => ({
  getBreakSessions: () => mockFetchBreakSessions(),
}));

const mockLoadAnalyticsDisabled = jest.fn();
const mockFetchAnalyticsDisabled = jest.fn();
jest.mock('../../settings/services/analyticsPreferenceService', () => ({
  loadAnalyticsDisabled: () => mockLoadAnalyticsDisabled(),
  fetchAnalyticsDisabled: () => mockFetchAnalyticsDisabled(),
}));

const OFF_MESSAGE =
  'Analytics are off. If you want to track your study time, mood trends, and break breakdowns, go to settings';

const bio = { id: 'bio', code: 'BIO 200', name: 'Biology', color: 'sage' };
const hist = { id: 'hist', code: 'HIST 110', name: 'History', color: 'coral' };

beforeEach(() => {
  mockLoadAnalyticsDisabled.mockResolvedValue(false);
  mockFetchAnalyticsDisabled.mockResolvedValue(false);
  // Sunday, November 15, 2026; the week began Monday, November 9.
  jest.useFakeTimers({ now: new Date(2026, 10, 15, 18, 0) });
  mockFetchStudySessions.mockReset().mockResolvedValue([
    { startedAt: new Date(2026, 9, 20), focusedSeconds: 3600, course: hist },
    { startedAt: new Date(2026, 10, 10), focusedSeconds: 3 * 3600 + 45 * 60, course: bio },
    { startedAt: new Date(2026, 10, 12), focusedSeconds: 2 * 3600 + 10 * 60, course: hist },
  ]);
  mockFetchCompletionDates.mockReset().mockResolvedValue([
    new Date(2026, 9, 21),
    new Date(2026, 10, 11),
  ]);
  mockFetchBreakSessions.mockReset().mockResolvedValue([
    { breakType: 'walk', startedAt: new Date(2026, 10, 2).toISOString(), durationSeconds: 60 * 60 },
    { breakType: 'walk', startedAt: new Date(2026, 10, 10).toISOString(), durationSeconds: 15 * 60 },
    { breakType: 'hydrate', startedAt: new Date(2026, 10, 11).toISOString(), durationSeconds: 5 * 60 },
  ]);
  mockFetchMoodCheckIns.mockReset().mockResolvedValue([
    { day: new Date(2026, 10, 9), ratings: { stressed: 5, tired: 5, anxious: 5, focused: 1, motivated: 1 } },
    { day: new Date(2026, 10, 11), ratings: { stressed: 2, focused: 4, motivated: 4 } },
  ]);
});

afterEach(() => {
  jest.useRealTimers();
});

async function renderAnalytics() {
  await render(
    <NavigationContainer>
      <AnalyticsStackNavigator />
    </NavigationContainer>,
  );
}

const WEEK_CARD =
  'Assignments completed, 1, +1 from last week. Average Study Time, 50m, +50m from last week';

describe('AnalyticsScreen (#29)', () => {
  it("shows this week's numbers on one card, time by class and mood trends", async () => {
    await renderAnalytics();

    expect(await screen.findByRole('button', { name: WEEK_CARD })).toBeOnTheScreen();
    expect(screen.getByText('Nov 9 – Nov 15')).toBeOnTheScreen();
    expect(screen.getByLabelText('BIO 200, 3h 45m')).toBeOnTheScreen();
    expect(screen.getByLabelText('HIST 110, 2h 10m')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Week', selected: true })).toBeOnTheScreen();
    expect(
      await screen.findByLabelText(
        'Mood Trends. Monday: stressed, tired and anxious 5 out of 5, focused and motivated 1 out of 5, ' +
          'Tuesday: no check-in, Wednesday: stressed, tired and anxious 2 out of 5, focused and motivated 4 out of 5, ' +
          'Thursday: no check-in, ' +
          'Friday: no check-in, Saturday: no check-in, Sunday: no check-in',
      ),
    ).toBeOnTheScreen();
    // The overview's chart is bare: no mood levels down the side.
    expect(screen.queryByText('Fantastic')).toBeNull();
    expect(screen.queryByText('Low')).toBeNull();
    expect(mockFetchMoodCheckIns).toHaveBeenCalled();
  });

  it('switches to Month and Total', async () => {
    await renderAnalytics();
    await screen.findByLabelText('BIO 200, 3h 45m');

    await fireEvent.press(screen.getByRole('tab', { name: 'Month' }));
    expect(screen.getByText('November 2026')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Assignments completed, 1, +1 from last month. Average Study Time, 23m, +23m from last month',
      }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Total' }));
    expect(screen.getByText('All time')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Assignments completed, 2. Average Study Time, 15m' }),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('HIST 110, 3h 10m')).toBeOnTheScreen();
  });

  it('opens Study time from the card on the same period, and goes back', async () => {
    await renderAnalytics();
    await fireEvent.press(screen.getByRole('tab', { name: 'Month' }));

    await fireEvent.press(await screen.findByRole('button', { name: /^Assignments completed, 1/ }));

    expect(await screen.findByRole('header', { name: 'Study Time' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Month', selected: true })).toBeOnTheScreen();
    expect(await screen.findByText('Weekly study time')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('November 2026')).toBeOnTheScreen();
  });

  it('shows the Break tracker on the Mood trends card, and opens Moods & Breaks', async () => {
    await renderAnalytics();

    const card = await screen.findByRole('button', {
      name:
        'Mood & Break Trends. Monday: stressed, tired and anxious 5 out of 5, focused and motivated 1 out of 5, ' +
          'Tuesday: no check-in, Wednesday: stressed, tired and anxious 2 out of 5, focused and motivated 4 out of 5, ' +
          'Thursday: no check-in, ' +
        'Friday: no check-in, Saturday: no check-in, Sunday: no check-in. ' +
        'Total break time, 20m, −67% from last week. Total breaks, 2',
    });

    await fireEvent.press(card);

    expect(await screen.findByRole('header', { name: 'Moods & Breaks' })).toBeOnTheScreen();
    expect(await screen.findByLabelText('Short Walk, 15m')).toBeOnTheScreen();
  });

  it('shows empty charts with nothing recorded', async () => {
    mockFetchStudySessions.mockResolvedValue([]);
    mockFetchMoodCheckIns.mockResolvedValue([]);
    await renderAnalytics();

    expect(await screen.findByText('Study time you record in a focus session shows up here.')).toBeOnTheScreen();
    expect(screen.getByLabelText('0m total')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Mood Trends. No check-ins yet')).toBeOnTheScreen();
  });

  it('shows a dash when study time cannot load', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockFetchStudySessions.mockRejectedValue(new Error('offline'));
    await renderAnalytics();

    expect(
      await screen.findByRole('button', {
        name: 'Assignments completed, 1, +1 from last week. Average Study Time, not available',
      }),
    ).toBeOnTheScreen();
  });
});

describe('AnalyticsScreen: Analytics turned off in Settings', () => {
  it('says Analytics are off instead of showing progress, and loads none of it', async () => {
    mockLoadAnalyticsDisabled.mockResolvedValue(true);
    mockFetchAnalyticsDisabled.mockResolvedValue(true);
    await renderAnalytics();

    expect(await screen.findByText(OFF_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByRole('tab', { name: 'Week' })).toBeNull();
    expect(screen.queryByRole('button', { name: WEEK_CARD })).toBeNull();
    expect(mockFetchStudySessions).not.toHaveBeenCalled();
    expect(mockFetchCompletionDates).not.toHaveBeenCalled();
    expect(mockFetchMoodCheckIns).not.toHaveBeenCalled();
    expect(mockFetchBreakSessions).not.toHaveBeenCalled();
  });

  it('shows progress again once the profile says Analytics is back on', async () => {
    mockLoadAnalyticsDisabled.mockResolvedValue(true);
    mockFetchAnalyticsDisabled.mockResolvedValue(false);
    await renderAnalytics();

    expect(await screen.findByRole('button', { name: WEEK_CARD })).toBeOnTheScreen();
    expect(screen.queryByText(OFF_MESSAGE)).toBeNull();
  });

  it('hides progress once the profile says Analytics was turned off elsewhere', async () => {
    mockFetchAnalyticsDisabled.mockResolvedValue(true);
    await renderAnalytics();

    expect(await screen.findByText(OFF_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: WEEK_CARD })).toBeNull();
  });
});
