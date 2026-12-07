import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { AnalyticsStackParamList } from '../../navigation/types';
import { MoodBreaksScreen } from '../screens/MoodBreaksScreen';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockFetchMoodCheckIns = jest.fn();
jest.mock('../../../repositories/moodCheckInsRepository', () => ({
  getCheckIns: () => mockFetchMoodCheckIns(),
}));

const mockFetchBreakSessions = jest.fn();
jest.mock('../../../repositories/breakSessionsRepository', () => ({
  getBreakSessions: () => mockFetchBreakSessions(),
}));

const Stack = createNativeStackNavigator<AnalyticsStackParamList>();

beforeEach(() => {
  // Sunday, November 15, 2026; the week began Monday, November 9.
  jest.useFakeTimers({ now: new Date(2026, 10, 15, 18, 0) });
  mockFetchMoodCheckIns.mockReset().mockResolvedValue([
    { day: new Date(2026, 10, 9), ratings: { stressed: 3, focused: 3 } },
    { day: new Date(2026, 10, 15), ratings: { stressed: 1, tired: 1, anxious: 1, focused: 5, motivated: 5 } },
  ]);
  mockFetchBreakSessions.mockReset().mockResolvedValue([
    { breakType: 'stretch', startedAt: new Date(2026, 10, 2).toISOString(), durationSeconds: 20 * 60 },
    { breakType: 'hydrate', startedAt: new Date(2026, 10, 10).toISOString(), durationSeconds: 3 * 60 },
    { breakType: 'walk', startedAt: new Date(2026, 10, 11).toISOString(), durationSeconds: 15 * 60 },
    { breakType: 'walk', startedAt: new Date(2026, 10, 12).toISOString(), durationSeconds: 10 * 60 },
  ]);
});

afterEach(() => {
  jest.useRealTimers();
});

async function renderMoodBreaks(period?: 'week' | 'month' | 'total') {
  await render(
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="MoodBreaks" component={MoodBreaksScreen} initialParams={{ period }} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe('MoodBreaksScreen (#29)', () => {
  it('shows mood trends, break totals and break types for the week', async () => {
    await renderMoodBreaks();

    expect(screen.getByRole('header', { name: 'Moods & Breaks' })).toBeOnTheScreen();
    expect(
      await screen.findByLabelText(
        'Mood Trends. Monday: stressed, tired and anxious 3 out of 5, focused and motivated 3 out of 5, ' +
          'Tuesday: no check-in, Wednesday: no check-in, Thursday: no check-in, Friday: no check-in, ' +
          'Saturday: no check-in, Sunday: stressed, tired and anxious 1 out of 5, focused and motivated 5 out of 5',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Mon')).toBeOnTheScreen();
    for (const level of ['High', 'Neutral', 'Low']) {
      expect(screen.getByText(level)).toBeOnTheScreen();
    }
    expect(await screen.findByLabelText('Total break time, 28m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Total breaks, 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('+40% from last week')).toBeOnTheScreen();
    expect(screen.getByText('+40%')).toBeOnTheScreen();
    expect(screen.getByText('from last week')).toBeOnTheScreen();
    expect(screen.getByLabelText('Short Walk, 25m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Hydration, 3m')).toBeOnTheScreen();
    expect(screen.queryByText('Deep Breathing')).toBeNull();
    expect(screen.getByLabelText('Stretching, 0m')).toBeOnTheScreen();
  });

  it('opens on the period chosen on the overview, and switches', async () => {
    await renderMoodBreaks('total');

    expect(screen.getByRole('tab', { name: 'Total', selected: true })).toBeOnTheScreen();
    expect(await screen.findByLabelText('Total break time, 48m')).toBeOnTheScreen();
    expect(screen.queryByText('from last week')).toBeNull();

    await fireEvent.press(screen.getByRole('tab', { name: 'Week' }));
    expect(screen.getByLabelText('Total break time, 28m')).toBeOnTheScreen();
  });

  it("still lists every kind of break with its picture when breaks can't load", async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockFetchBreakSessions.mockRejectedValue(new Error('relation "break_sessions" does not exist'));
    await renderMoodBreaks();

    for (const label of ['Short Walk', 'Stretching', 'Hydration']) {
      expect(await screen.findByLabelText(`${label}, not available`)).toBeOnTheScreen();
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(screen.getByLabelText('Total break time, not available')).toBeOnTheScreen();
  });
});
