import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { AnalyticsStackParamList } from '../../navigation/types';
import { StudyTimeScreen } from '../screens/StudyTimeScreen';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockFetchStudySessions = jest.fn();
jest.mock('../../../repositories/studySessionsRepository', () => ({
  fetchStudySessions: () => mockFetchStudySessions(),
}));

const Stack = createNativeStackNavigator<AnalyticsStackParamList>();

function session(startedAt: Date, minutes: number) {
  return { startedAt, focusedSeconds: minutes * 60, course: null };
}

beforeEach(() => {
  // Sunday, November 15, 2026; the week began Monday, November 9.
  jest.useFakeTimers({ now: new Date(2026, 10, 15, 18, 0) });
  mockFetchStudySessions.mockReset().mockResolvedValue([
    session(new Date(2026, 10, 3), 60),
    session(new Date(2026, 10, 4), 60),
    session(new Date(2026, 10, 9), 90),
    session(new Date(2026, 10, 12), 100),
    session(new Date(2026, 10, 12, 20), 40),
  ]);
});

afterEach(() => {
  jest.useRealTimers();
});

async function renderStudyTime() {
  await render(
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="StudyTime" component={StudyTimeScreen} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe('StudyTimeScreen (#29)', () => {
  it('shows daily study time, the average session and the best day', async () => {
    await renderStudyTime();

    expect(await screen.findByText('Your best day was Thursday')).toBeOnTheScreen();
    expect(screen.getByText('Daily study time')).toBeOnTheScreen();
    expect(screen.getByLabelText('Monday, 1h 30m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Thursday, 2h 20m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sunday, 0m')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Average session length, 1h 16m, +28% from last week'),
    ).toBeOnTheScreen();
    expect(screen.getByText('You studied 92% more this week than last. Keep going.')).toBeOnTheScreen();
  });

  it('switches to Total, without a comparison', async () => {
    await renderStudyTime();
    await screen.findByText('Your best day was Thursday');

    await fireEvent.press(screen.getByRole('tab', { name: 'Total' }));

    expect(screen.getByText('Monthly study time')).toBeOnTheScreen();
    expect(screen.getByLabelText('November 2026, 5h 50m')).toBeOnTheScreen();
    expect(screen.getByText('Your best month was November 2026')).toBeOnTheScreen();
    expect(screen.getByLabelText('Average session length, 1h 10m')).toBeOnTheScreen();
    expect(screen.getByText("You've studied 5h 50m in all. Keep going.")).toBeOnTheScreen();
  });

  it('invites a first session with nothing recorded', async () => {
    mockFetchStudySessions.mockResolvedValue([]);
    await renderStudyTime();

    expect(await screen.findByText('No study time yet')).toBeOnTheScreen();
    expect(screen.getByLabelText('Average session length, no sessions')).toBeOnTheScreen();
  });
});
