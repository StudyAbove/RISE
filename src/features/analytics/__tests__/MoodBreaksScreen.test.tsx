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
  ...jest.requireActual('../../../repositories/moodCheckInsRepository'),
  fetchMoodCheckIns: () => mockFetchMoodCheckIns(),
}));

const mockFetchBreakSessions = jest.fn();
jest.mock('../../../repositories/breakSessionsRepository', () => ({
  ...jest.requireActual('../../../repositories/breakSessionsRepository'),
  fetchBreakSessions: () => mockFetchBreakSessions(),
}));

const Stack = createNativeStackNavigator<AnalyticsStackParamList>();

beforeEach(() => {
  // Sunday, November 15, 2026; the week began Monday, November 9.
  jest.useFakeTimers({ now: new Date(2026, 10, 15, 18, 0) });
  mockFetchMoodCheckIns.mockReset().mockResolvedValue([
    { mood: 'neutral', checkedInAt: new Date(2026, 10, 9, 9) },
    { mood: 'fantastic', checkedInAt: new Date(2026, 10, 15, 9) },
  ]);
  mockFetchBreakSessions.mockReset().mockResolvedValue([
    { breakType: 'stretch', startedAt: new Date(2026, 10, 2), durationSeconds: 20 * 60 },
    { breakType: 'breathing', startedAt: new Date(2026, 10, 10), durationSeconds: 3 * 60 },
    { breakType: 'walk', startedAt: new Date(2026, 10, 11), durationSeconds: 15 * 60 },
    { breakType: 'walk', startedAt: new Date(2026, 10, 12), durationSeconds: 10 * 60 },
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
        'Mood Trends. Monday: Neutral, Tuesday: no check-in, Wednesday: no check-in, ' +
          'Thursday: no check-in, Friday: no check-in, Saturday: no check-in, Sunday: Fantastic',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Mon')).toBeOnTheScreen();
    for (const level of ['Fantastic', 'Good', 'Neutral', 'Low']) {
      expect(screen.getByText(level)).toBeOnTheScreen();
    }
    expect(await screen.findByLabelText('Total break time, 28m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Total breaks, 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('+40% from last week')).toBeOnTheScreen();
    expect(screen.getByText('+40%')).toBeOnTheScreen();
    expect(screen.getByText('from last week')).toBeOnTheScreen();
    expect(screen.getByLabelText('Short Walk, 25m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Deep Breathing, 3m')).toBeOnTheScreen();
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
});
