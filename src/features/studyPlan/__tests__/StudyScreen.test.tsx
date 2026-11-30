import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Assignment } from '../../../repositories/assignmentsRepository';
import { StudyScreen } from '../screens/StudyScreen';

const mockFetchAssignments = jest.fn();
const mockNavigate = jest.fn();
const mockRequestImpactRanking = jest.fn();

// Monday, November 9, 2026 at noon, local time.
const mockNow = new Date(2026, 10, 9, 12, 0);

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  // Run the effect as if Study is open.
  return {
    useFocusEffect: (effect: () => () => void) => useEffect(effect, [effect]),
    useNavigation: () => ({ navigate: mockNavigate }),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../../../hooks/useScrollToTopOnTabPress', () => ({
  useScrollToTopOnTabPress: () => ({ onScroll: undefined }),
}));

jest.mock('../../../hooks/useCurrentDate', () => ({
  useCurrentDate: () => mockNow,
}));

jest.mock('../../home/components/HomeSkyBackdrop', () => ({
  HomeSkyBackdrop: () => null,
}));

jest.mock('../../settings/components/SettingsButton', () => ({
  SettingsButton: () => null,
}));

jest.mock('../../../lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'student' } } }, error: null }) },
  },
}));

jest.mock('../../../repositories/assignmentsRepository', () => ({
  fetchAssignments: () => mockFetchAssignments(),
}));

jest.mock('../../../repositories/assignmentImpactRepository', () => ({
  requestImpactRanking: (ids: string[]) => mockRequestImpactRanking(ids),
}));

function assignment(overrides: Partial<Assignment>): Assignment {
  return {
    id: 'a1',
    title: 'Problem Set',
    description: null,
    dueAt: new Date(2026, 10, 20, 23, 59),
    completed: false,
    source: 'canvas',
    courseName: null,
    courseCode: 'EE 381',
    courseColor: '#8FA8F0',
    courseTint: '#E3E9FC',
    pointsPossible: null,
    htmlUrl: null,
    estimatedMinutes: 60,
    kind: 'homework',
    ...overrides,
  };
}

describe('StudyScreen', () => {
  beforeEach(() => {
    mockFetchAssignments.mockReset();
    mockNavigate.mockClear();
    mockRequestImpactRanking.mockReset();
    // Tests that don't check the warning leave the ranking pending.
    mockRequestImpactRanking.mockReturnValue(new Promise(() => {}));
  });

  it('groups unfinished work into Overdue, Due Today, and Upcoming', async () => {
    mockFetchAssignments.mockResolvedValue([
      assignment({ id: 'o', title: 'Quiz 3', dueAt: new Date(2026, 10, 8) }),
      assignment({ id: 't', title: 'Lab 4', dueAt: new Date(2026, 10, 9, 23, 59) }),
      assignment({ id: 'u', title: 'Essay', dueAt: new Date(2026, 10, 12) }),
      assignment({ id: 'd', title: 'Finished Lab', dueAt: new Date(2026, 10, 10), completed: true }),
      assignment({ id: 'l', title: 'Final Project', dueAt: new Date(2026, 11, 10) }),
    ]);

    await render(<StudyScreen />);

    expect(await screen.findByRole('header', { name: 'Overdue' })).toBeTruthy();
    expect(screen.getByText('Due Today')).toBeTruthy();
    expect(screen.getByText('Upcoming')).toBeTruthy();
    expect(screen.getByText('Quiz 3')).toBeTruthy();
    expect(screen.getByText('Lab 4')).toBeTruthy();
    expect(screen.getByText('Essay')).toBeTruthy();

    // Completed work and work due after this week stay on List.
    expect(screen.queryByText('Finished Lab')).toBeNull();
    expect(screen.queryByText('Final Project')).toBeNull();
  });

  it('skips Overdue when nothing is overdue and says when a section is empty', async () => {
    mockFetchAssignments.mockResolvedValue([
      assignment({ title: 'Essay', dueAt: new Date(2026, 10, 12) }),
    ]);

    await render(<StudyScreen />);

    expect(await screen.findByText('Nothing due today.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Overdue' })).toBeNull();
  });

  it('opens List from View all', async () => {
    mockFetchAssignments.mockResolvedValue([
      assignment({ title: 'Essay', dueAt: new Date(2026, 10, 12) }),
    ]);

    await render(<StudyScreen />);
    await fireEvent.press(await screen.findByLabelText('View all assignments'));

    expect(mockNavigate).toHaveBeenCalledWith('List');
  });

  it('shows overall progress on work due soon', async () => {
    mockFetchAssignments.mockResolvedValue([
      assignment({ id: 'done', title: 'Finished Lab', dueAt: new Date(2026, 10, 10), completed: true }),
      assignment({ id: 'todo', title: 'Essay', dueAt: new Date(2026, 10, 12) }),
    ]);

    await render(<StudyScreen />);

    expect(
      await screen.findByLabelText(
        'Overall progress on work due soon, 50%. 1 completed, 0 in progress, 1 need to start.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('Need to Start')).toBeTruthy();
  });

  it('hides the progress chart when nothing is due soon', async () => {
    mockFetchAssignments.mockResolvedValue([
      assignment({ title: 'Final Project', kind: 'project', dueAt: new Date(2026, 11, 10) }),
    ]);

    await render(<StudyScreen />);

    expect(await screen.findByText('Nothing due today.')).toBeTruthy();
    expect(screen.queryByText('Overall Progress')).toBeNull();
  });

  describe('most impactful warning', () => {
    const cardFor = (title: string) =>
      screen.getByRole('button', { name: new RegExp(title) });

    it("puts a red warning over the dot of Claude's top-ranked assignment", async () => {
      mockFetchAssignments.mockResolvedValue([
        assignment({ id: 'hw', title: 'Problem Set', dueAt: new Date(2026, 10, 10) }),
        assignment({ id: 'exam', title: 'Midterm', kind: 'exam', dueAt: new Date(2026, 10, 12) }),
        assignment({ id: 'lab', title: 'Lab 4', kind: 'lab', dueAt: new Date(2026, 10, 13) }),
      ]);
      mockRequestImpactRanking.mockResolvedValue({
        mostImpactfulId: 'exam',
        reason: 'The midterm is worth 25% of your grade.',
        assignments: [],
      });

      await render(<StudyScreen />);

      expect(
        await screen.findByLabelText(/^Most important for your grades\. Midterm\./),
      ).toBeTruthy();
      expect(screen.getAllByTestId('most-impactful-warning')).toHaveLength(1);
      // Soonest due first, as getImpactCandidates orders them.
      expect(mockRequestImpactRanking).toHaveBeenCalledWith(['hw', 'exam', 'lab']);
      expect(cardFor('Problem Set').props.accessibilityLabel).not.toMatch(/Most important/);
    });

    it('only ranks work shown on Study, so the warning is always on screen', async () => {
      mockFetchAssignments.mockResolvedValue([
        assignment({ id: 'hw', title: 'Problem Set', dueAt: new Date(2026, 10, 10) }),
        assignment({ id: 'exam', title: 'Midterm', kind: 'exam', dueAt: new Date(2026, 10, 12) }),
        assignment({ id: 'lab', title: 'Lab 4', kind: 'lab', dueAt: new Date(2026, 10, 13) }),
        // Due soon for a project (2 weeks), but past Study's 7 days.
        assignment({ id: 'project', title: 'Final Project', kind: 'project', dueAt: new Date(2026, 10, 19) }),
      ]);
      mockRequestImpactRanking.mockResolvedValue({
        mostImpactfulId: 'lab',
        reason: null,
        assignments: [],
      });

      await render(<StudyScreen />);

      expect(
        await screen.findByLabelText(/^Most important for your grades\. Lab 4\./),
      ).toBeTruthy();
      expect(mockRequestImpactRanking).toHaveBeenCalledWith(['hw', 'exam', 'lab']);
    });

    it('ranks 2 due-soon assignments by grade, not just by which is due first', async () => {
      mockFetchAssignments.mockResolvedValue([
        assignment({ id: 'later', title: 'Essay', dueAt: new Date(2026, 10, 12) }),
        assignment({ id: 'soon', title: 'Problem Set', dueAt: new Date(2026, 10, 10) }),
      ]);
      mockRequestImpactRanking.mockResolvedValue({
        mostImpactfulId: 'later',
        reason: 'Essay is worth about 10% of your PSY 100 grade.',
        assignments: [],
      });

      await render(<StudyScreen />);

      expect(
        await screen.findByLabelText(/^Most important for your grades\. Essay\./),
      ).toBeTruthy();
      expect(mockRequestImpactRanking).toHaveBeenCalledWith(['soon', 'later']);
    });

    it('marks the only due-soon assignment without asking the backend', async () => {
      mockFetchAssignments.mockResolvedValue([
        assignment({ id: 'only', title: 'Problem Set', dueAt: new Date(2026, 10, 10) }),
      ]);

      await render(<StudyScreen />);

      expect(
        await screen.findByLabelText(/^Most important for your grades\. Problem Set\./),
      ).toBeTruthy();
      expect(mockRequestImpactRanking).not.toHaveBeenCalled();
    });

    it('shows no warning if the ranking fails', async () => {
      mockFetchAssignments.mockResolvedValue([
        assignment({ id: 'a', title: 'Problem Set', dueAt: new Date(2026, 10, 10) }),
        assignment({ id: 'b', title: 'Essay', dueAt: new Date(2026, 10, 11) }),
        assignment({ id: 'c', title: 'Lab 4', dueAt: new Date(2026, 10, 12) }),
      ]);
      mockRequestImpactRanking.mockRejectedValue(new Error('offline'));

      await render(<StudyScreen />);

      expect(await screen.findByText('Lab 4')).toBeTruthy();
      await waitFor(() => expect(mockRequestImpactRanking).toHaveBeenCalled());
      expect(screen.queryByTestId('most-impactful-warning')).toBeNull();
    });
  });
});
