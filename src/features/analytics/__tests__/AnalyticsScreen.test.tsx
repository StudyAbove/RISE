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
  ...jest.requireActual('../../../repositories/moodCheckInsRepository'),
  fetchMoodCheckIns: () => mockFetchMoodCheckIns(),
}));

const bio = { id: 'bio', code: 'BIO 200', name: 'Biology', color: 'sage' };
const hist = { id: 'hist', code: 'HIST 110', name: 'History', color: 'coral' };

beforeEach(() => {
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
  mockFetchMoodCheckIns.mockReset().mockResolvedValue([
    { mood: 'low', checkedInAt: new Date(2026, 10, 9, 8) },
    { mood: 'high', checkedInAt: new Date(2026, 10, 11, 8) },
    { mood: 'neutral', checkedInAt: new Date(2026, 10, 11, 20) },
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
  'Assignments completed, 1, +1 from last week. Time spent studying, 5h 55m, +5h 55m from last week';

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
        'Mood trends. Monday: Low, Tuesday: no check-in, Wednesday: High, Thursday: no check-in, ' +
          'Friday: no check-in, Saturday: no check-in, Sunday: no check-in',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('High')).toBeOnTheScreen();
    expect(screen.getByText('Neutral')).toBeOnTheScreen();
    expect(screen.getByText('Low')).toBeOnTheScreen();
  });

  it('switches to Month and Total', async () => {
    await renderAnalytics();
    await screen.findByLabelText('BIO 200, 3h 45m');

    await fireEvent.press(screen.getByRole('tab', { name: 'Month' }));
    expect(screen.getByText('November 2026')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Assignments completed, 1, +1 from last month. Time spent studying, 5h 55m, +5h 55m from last month',
      }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Total' }));
    expect(screen.getByText('All time')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Assignments completed, 2. Time spent studying, 6h 55m' }),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('HIST 110, 3h 10m')).toBeOnTheScreen();
  });

  it('opens Study time from the card on the same period, and goes back', async () => {
    await renderAnalytics();
    await fireEvent.press(screen.getByRole('tab', { name: 'Month' }));

    await fireEvent.press(await screen.findByRole('button', { name: /^Assignments completed, 1/ }));

    expect(await screen.findByRole('header', { name: 'Study time' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Month', selected: true })).toBeOnTheScreen();
    expect(await screen.findByText('Weekly study time')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('November 2026')).toBeOnTheScreen();
  });

  it('shows empty charts with nothing recorded', async () => {
    mockFetchStudySessions.mockResolvedValue([]);
    mockFetchMoodCheckIns.mockResolvedValue([]);
    await renderAnalytics();

    expect(await screen.findByText('Study time you record in a focus session shows up here.')).toBeOnTheScreen();
    expect(screen.getByLabelText('0m total')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Mood trends. No check-ins yet')).toBeOnTheScreen();
  });

  it('shows a dash when study time cannot load', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockFetchStudySessions.mockRejectedValue(new Error('offline'));
    await renderAnalytics();

    expect(
      await screen.findByRole('button', {
        name: 'Assignments completed, 1, +1 from last week. Time spent studying, not available',
      }),
    ).toBeOnTheScreen();
  });
});
