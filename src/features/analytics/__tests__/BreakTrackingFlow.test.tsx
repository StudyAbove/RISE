import { NavigationContainer, useNavigation } from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { BreakSessionScreen } from '../../breaks/screens/BreakSessionScreen';
import type { RootStackParamList } from '../../navigation/types';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { MoodBreaksScreen } from '../screens/MoodBreaksScreen';

/**
 * From taking a break to seeing it on Analytics (#29, #69): each break type
 * runs in the real break screen, is saved through the real breaks repository,
 * and is read back by the real Analytics screens. Only Supabase is replaced,
 * by a table kept in memory.
 */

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

// Analytics' other cards aren't part of this test.
jest.mock('../../../repositories/studySessionsRepository', () => ({
  fetchStudySessions: async () => [],
}));
jest.mock('../../../repositories/assignmentsRepository', () => ({
  fetchCompletionDates: async () => [],
}));
jest.mock('../../../repositories/moodCheckInsRepository', () => ({
  getCheckIns: async () => [],
}));

type BreakRow = {
  id: string;
  user_id: string;
  client_session_id: string;
  assignment_id: string | null;
  assignment_kind: string | null;
  break_type: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
};

// The break_sessions table, in memory.
const mockBreakRows: BreakRow[] = [];

const mockBreakStorage = new Map<string, string>();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: jest.fn(
      (key: string) => mockBreakStorage.get(key) ?? null,
    ),
    setItemSync: jest.fn((key: string, value: string) => {
      mockBreakStorage.set(key, value);
    }),
  },
}));

beforeEach(() => {
  mockBreakStorage.clear();
});

jest.mock('../../../lib/supabase', () => {
  function selectQuery(table: string) {
    let since: string | null = null;
    const query = {
      order: () => query,
      gte: (_column: string, value: string) => {
        since = value;
        return query;
      },
      range: async (from: number, to: number) => {
        if (table !== 'break_sessions') return { data: [], error: null };
        const rows = mockBreakRows
          .filter((row) => since === null || row.started_at >= since)
          .sort((a, b) => a.started_at.localeCompare(b.started_at));
        return { data: rows.slice(from, to + 1), error: null };
      },
    };
    return query;
  }

  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'student' } } }, error: null }),
      },
      from: (table: string) => ({
        select: () => selectQuery(table),
        upsert: async (row: Omit<BreakRow, 'id' | 'user_id' | 'assignment_kind'>) => {
          // Like the unique (user_id, client_session_id) with ignoreDuplicates.
          if (!mockBreakRows.some((saved) => saved.client_session_id === row.client_session_id)) {
            mockBreakRows.push({
              ...row,
              id: `break-${mockBreakRows.length + 1}`,
              user_id: 'student',
              assignment_kind: null,
            });
          }
          return { error: null };
        },
      }),
    },
  };
});

type TestStackParamList = RootStackParamList & {
  FocusStandIn: undefined;
  AnalyticsOverview: undefined;
  MoodBreaks: undefined;
};

const Stack = createNativeStackNavigator<TestStackParamList>();

const BREAK_TYPES = [
  { breakId: 'walk', label: 'Short Walk', minutes: 15 },
  { breakId: 'stretch', label: 'Stretching', minutes: 15 },
  { breakId: 'hydrate', label: 'Hydration', minutes: 5 },
] as const;

// Stands in for the focus session's Take a Break button, which passes the
// chosen break and the assignment along.
function FocusStandIn() {
  const navigation = useNavigation<NativeStackNavigationProp<TestStackParamList>>();

  return (
    <>
      {BREAK_TYPES.map(({ breakId }) => (
        <Pressable
          key={breakId}
          accessibilityRole="button"
          onPress={() => navigation.navigate('BreakSession', { breakId, assignmentId: 'assignment-1' })}
        >
          <Text>{`Start ${breakId}`}</Text>
        </Pressable>
      ))}
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('AnalyticsOverview')}>
        <Text>Open Analytics</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('MoodBreaks')}>
        <Text>Open Moods & Breaks</Text>
      </Pressable>
    </>
  );
}

async function renderApp() {
  await render(
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
        <Stack.Screen name="FocusStandIn" component={FocusStandIn} />
        <Stack.Screen name="BreakSession" component={BreakSessionScreen} />
        <Stack.Screen name="AnalyticsOverview" component={AnalyticsScreen} />
        <Stack.Screen name="MoodBreaks" component={MoodBreaksScreen} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

async function advanceMinutes(minutes: number) {
  await act(async () => {
    jest.advanceTimersByTime(minutes * 60 * 1000);
  });
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}

/** Takes a break, either until its timer runs out or ending it early. */
async function takeBreak(breakId: string, minutes: number, endEarly: boolean) {
  await press(`Start ${breakId}`);
  expect(await screen.findByText('Break Session')).toBeOnTheScreen();

  await advanceMinutes(minutes);
  if (endEarly) await press('Return from break');

  // Back at the focus session either way.
  expect(await screen.findByText('Open Analytics')).toBeOnTheScreen();
}

beforeEach(() => {
  // Wednesday, November 11, 2026, 10 AM.
  jest.useFakeTimers({ now: new Date(2026, 10, 11, 10, 0) });
  mockBreakRows.length = 0;
});

afterEach(async () => {
  await cleanup();
  jest.useRealTimers();
});

describe('taking a break shows up on Analytics (#29, #69)', () => {
  it.each(BREAK_TYPES)(
    'saves a full $label break and shows it on Moods & Breaks',
    async ({ breakId, label, minutes }) => {
      await renderApp();
      await takeBreak(breakId, minutes, false);

      expect(mockBreakRows).toHaveLength(1);
      expect(mockBreakRows[0]).toMatchObject({
        break_type: breakId,
        assignment_id: 'assignment-1',
        duration_seconds: minutes * 60,
      });

      await press('Open Moods & Breaks');

      expect(await screen.findByLabelText(`Total break time, ${minutes}m`)).toBeOnTheScreen();
      expect(screen.getByLabelText('Total breaks, 1')).toBeOnTheScreen();
      expect(screen.getByLabelText(`${label}, ${minutes}m`)).toBeOnTheScreen();
      for (const other of BREAK_TYPES.filter((type) => type.breakId !== breakId)) {
        expect(screen.getByLabelText(`${other.label}, 0m`)).toBeOnTheScreen();
      }
    },
  );

  it.each(BREAK_TYPES)(
    'saves only the time taken when a $label break ends early',
    async ({ breakId, label }) => {
      await renderApp();
      await takeBreak(breakId, 3, true);

      expect(mockBreakRows).toHaveLength(1);
      expect(mockBreakRows[0]).toMatchObject({ break_type: breakId, duration_seconds: 180 });

      await press('Open Moods & Breaks');
      expect(await screen.findByLabelText(`${label}, 3m`)).toBeOnTheScreen();
    },
  );

  it('adds up every break type on the Analytics card and Moods & Breaks', async () => {
    await renderApp();
    await takeBreak('walk', 10, true);
    await takeBreak('stretch', 15, false);
    await takeBreak('hydrate', 5, false);

    expect(mockBreakRows.map((row) => [row.break_type, row.duration_seconds])).toEqual([
      ['walk', 600],
      ['stretch', 900],
      ['hydrate', 300],
    ]);

    await press('Open Analytics');
    expect(
      await screen.findByRole('button', {
        name: /^Total break time, 30m\. Total breaks, 3\. \+30m from last week$/,
      }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: /^Mood trends\./ }));
    expect(await screen.findByLabelText('Stretching, 15m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Short Walk, 10m')).toBeOnTheScreen();
    expect(screen.getByLabelText('Hydration, 5m')).toBeOnTheScreen();
    expect(screen.getByLabelText('+30m from last week')).toBeOnTheScreen();
  });
});
