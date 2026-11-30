import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  setAssignmentCompleted,
  type Assignment,
} from '../../../repositories/assignmentsRepository';
import {
  fetchMicrotasks,
  requestMicrotaskGeneration,
  setMicrotaskCompleted,
  type Microtask,
} from '../../../repositories/microtasksRepository';
import {
  fetchAiDisabled,
  loadAiDisabled,
} from '../../settings/services/aiPreferenceService';
import { AssignmentMicrotasks } from '../components/AssignmentMicrotasks';

// These tests use sample responses, not real accounts or AI requests.
jest.mock('../../../repositories/microtasksRepository', () => ({
  fetchMicrotasks: jest.fn(),
  setMicrotaskCompleted: jest.fn(),
  requestMicrotaskGeneration: jest.fn(),
  MicrotaskGenerationError: class extends Error {},
}));

jest.mock('../../../repositories/assignmentsRepository', () => ({
  setAssignmentCompleted: jest.fn(async () => undefined),
}));

jest.mock('../../settings/services/aiPreferenceService', () => ({
  loadAiDisabled: jest.fn(async () => false),
  fetchAiDisabled: jest.fn(async () => false),
}));

const mockFetch = jest.mocked(fetchMicrotasks);
const mockLoadAiDisabled = jest.mocked(loadAiDisabled);
const mockFetchAiDisabled = jest.mocked(fetchAiDisabled);
const mockGenerate = jest.mocked(requestMicrotaskGeneration);
const mockSetCompleted = jest.mocked(setMicrotaskCompleted);
const mockSetAssignmentCompleted = jest.mocked(setAssignmentCompleted);

const assignment: Assignment = {
  id: 'assignment-1',
  title: 'Osmosis Lab Report',
  description: 'Write up experimental results and a conclusion.',
  dueAt: new Date('2026-11-13T23:59:00Z'),
  completed: false,
  source: 'canvas',
  courseName: 'Cell Biology',
  courseCode: 'BIO 200',
  courseColor: '#A8BEA3',
  courseTint: '#EAF0E8',
  pointsPossible: 50,
  htmlUrl: null,
  estimatedMinutes: 80,
  kind: 'lab',
};

function savedTask(
  overrides: Partial<Microtask> = {},
): Microtask {
  return {
    id: 'task-1',
    assignmentId: assignment.id,
    title: 'Organize experimental data',
    position: 1,
    estimatedMinutes: 15,
    completed: false,
    sourceBasis: 'test-basis',
    planTotalMinutes: 80,
    ...overrides,
  };
}

beforeEach(() => {
  mockFetch.mockReset();
  mockGenerate.mockReset();
  mockSetCompleted.mockReset();
  mockSetCompleted.mockResolvedValue(false);
  mockLoadAiDisabled.mockReset().mockResolvedValue(false);
  mockFetchAiDisabled.mockReset().mockResolvedValue(false);

  mockFetch.mockResolvedValue([]);
  mockGenerate.mockResolvedValue({
    status: 'ready',
    created: false,
  });
});

describe('AssignmentMicrotasks', () => {
  it('displays saved task titles, estimates, and progress', async () => {
    mockFetch.mockResolvedValue([
      savedTask(),
      savedTask({
        id: 'task-2',
        title: 'Write the conclusion',
        position: 2,
        estimatedMinutes: 65,
        completed: true,
      }),
    ]);

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(
      await screen.findByText('Organize experimental data'),
    ).toBeTruthy();

    expect(screen.getByText('Write the conclusion')).toBeTruthy();
    expect(screen.getByText('Est. 15m')).toBeTruthy();
    expect(screen.getByText('1 / 2 tasks')).toBeTruthy();

    expect(
      screen.getByRole('progressbar').props.accessibilityValue,
    ).toMatchObject({
      min: 0,
      max: 100,
      // The finished task is 65 of the 80 minutes.
      now: 81,
    });

    // What's left: the unfinished 15-minute task.
    expect(screen.getByText('1 task left · about 15m')).toBeTruthy();

    expect(mockFetch).toHaveBeenCalledWith(assignment.id);
  });

  it('automatically generates missing tasks and reads the saved results', async () => {
    mockFetch
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([savedTask({ estimatedMinutes: 80 })]);

    mockGenerate.mockResolvedValue({
      status: 'ready',
      created: true,
    });

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(
      await screen.findByText('Organize experimental data'),
    ).toBeTruthy();

    expect(mockGenerate).toHaveBeenCalledWith(assignment.id);
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(screen.getByText('0 / 1 tasks')).toBeTruthy();

    expect(
      screen.queryByRole('button', { name: 'Create microtasks' }),
    ).toBeNull();
  });

  it('shows generation progress without starting duplicate requests', async () => {
    let finishGeneration!: (
      result: Awaited<ReturnType<typeof requestMicrotaskGeneration>>,
    ) => void;

    mockFetch
      .mockResolvedValueOnce([])
      .mockResolvedValue([savedTask()]);

    mockGenerate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishGeneration = resolve;
        }),
    );

    const view = await render(
      <AssignmentMicrotasks assignment={assignment} />,
    );

    expect(
      await screen.findByText('Creating microtasks…'),
    ).toBeTruthy();

    await view.rerender(
      <AssignmentMicrotasks assignment={{ ...assignment }} />,
    );

    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).toBeNull();

    await act(async () => {
      finishGeneration({ status: 'ready', created: true });
    });

    expect(
      await screen.findByText('Organize experimental data'),
    ).toBeTruthy();
  });

  it('does not offer generation without a saved assignment estimate', async () => {
    await render(
      <AssignmentMicrotasks
        assignment={{ ...assignment, estimatedMinutes: null }}
      />,
    );

    expect(
      await screen.findByText('No microtasks available yet.'),
    ).toBeTruthy();

    expect(
      screen.queryByRole('button', { name: 'Create microtasks' }),
    ).toBeNull();

    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('does not generate tasks when AI is turned off in Settings', async () => {
    mockFetchAiDisabled.mockResolvedValue(true);

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(
      await screen.findByText(/AI features are turned off in Settings/),
    ).toBeTruthy();

    expect(mockGenerate).not.toHaveBeenCalled();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('allows generation when AI was re-enabled on another device', async () => {
    mockLoadAiDisabled.mockResolvedValue(true);
    mockFetchAiDisabled.mockResolvedValue(false);

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(mockFetchAiDisabled).toHaveBeenCalled();
    expect(mockGenerate).toHaveBeenCalledWith(assignment.id);
    expect(mockLoadAiDisabled).not.toHaveBeenCalled();
  });

  it('prevents generation when AI was disabled on another device', async () => {
    mockLoadAiDisabled.mockResolvedValue(false);
    mockFetchAiDisabled.mockResolvedValue(true);

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(
      await screen.findByText(/AI features are turned off in Settings/),
    ).toBeTruthy();

    expect(mockGenerate).not.toHaveBeenCalled();
    expect(mockLoadAiDisabled).not.toHaveBeenCalled();
  });

  it('uses the cached disabled preference when the profile cannot load', async () => {
    mockFetchAiDisabled.mockRejectedValue(new Error('offline'));
    mockLoadAiDisabled.mockResolvedValue(true);

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(
      await screen.findByText(/AI features are turned off in Settings/),
    ).toBeTruthy();

    expect(mockLoadAiDisabled).toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('uses the cached enabled preference when the profile cannot load', async () => {
    mockFetchAiDisabled.mockRejectedValue(new Error('offline'));
    mockLoadAiDisabled.mockResolvedValue(false);

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(mockLoadAiDisabled).toHaveBeenCalled();
    expect(mockGenerate).toHaveBeenCalledWith(assignment.id);
  });

  it('lets the student retry a failed task load', async () => {
    mockFetch
      .mockRejectedValueOnce(new Error('Connection failed'))
      .mockResolvedValueOnce([]);

    await render(
      <AssignmentMicrotasks
        assignment={{ ...assignment, estimatedMinutes: null }}
      />,
    );

    expect(
      await screen.findByText('Couldn’t load microtasks.'),
    ).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Try again' }),
    );

    expect(
      await screen.findByText('No microtasks available yet.'),
    ).toBeTruthy();

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('keeps the empty state when assignment information is insufficient', async () => {
    mockGenerate.mockResolvedValue({
      status: 'insufficient_information',
      created: false,
    });

    await render(<AssignmentMicrotasks assignment={assignment} />);



    expect(
      await screen.findByText(
        'There isn’t enough assignment information to create useful steps yet.',
      ),
    ).toBeTruthy();

    expect(
      screen.getByText('No microtasks available yet.'),
    ).toBeTruthy();

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('warns about an outdated plan while preserving its saved tasks', async () => {
    mockFetch.mockResolvedValue([savedTask()]);

    mockGenerate.mockResolvedValue({
      status: 'outdated',
      created: false,
    });

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(
      await screen.findByText(
        'This assignment has changed since these tasks were created. ' +
        'Your saved tasks have been kept.',
      ),
    ).toBeTruthy();

    expect(
      screen.getByText('Organize experimental data'),
    ).toBeTruthy();

    expect(screen.getByText('0 / 1 tasks')).toBeTruthy();
  });
});
describe('AssignmentMicrotasks selection and undo', () => {
  it('selects and deselects without completing a task or changing progress', async () => {
    const task = savedTask();
    const onSelectionChange = jest.fn();

    mockFetch.mockResolvedValue([task]);

    await render(
      <AssignmentMicrotasks
        assignment={assignment}
        onSelectionChange={onSelectionChange}
      />,
    );

    const card = await screen.findByRole('button', {
      name: /Step 1\. Organize experimental data/,
    });

    await fireEvent.press(card);

    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenLastCalledWith([task]);
    });

    expect(
      screen.getByRole('button', {
        name: /Step 1\. Organize experimental data/,
      }).props.accessibilityState.selected,
    ).toBe(true);

    expect(screen.getByText('0 / 1 tasks')).toBeTruthy();
    expect(mockSetCompleted).not.toHaveBeenCalled();

    await fireEvent.press(
      screen.getByRole('button', {
        name: /Step 1\. Organize experimental data/,
      }),
    );

    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenLastCalledWith([]);
    });

    expect(
      screen.getByRole('button', {
        name: /Step 1\. Organize experimental data/,
      }).props.accessibilityState.selected,
    ).toBe(false);

    expect(mockSetCompleted).not.toHaveBeenCalled();
  });

  it('reports multiple selected tasks in their saved order', async () => {
    const first = savedTask();
    const second = savedTask({
      id: 'task-2',
      title: 'Write the conclusion',
      position: 2,
      estimatedMinutes: 65,
    });
    const onSelectionChange = jest.fn();

    mockFetch.mockResolvedValue([first, second]);

    await render(
      <AssignmentMicrotasks
        assignment={assignment}
        onSelectionChange={onSelectionChange}
      />,
    );

    // Select the second task first to verify saved order is preserved.
    await fireEvent.press(
      await screen.findByRole('button', {
        name: /Step 2\. Write the conclusion/,
      }),
    );

    await fireEvent.press(
      screen.getByRole('button', {
        name: /Step 1\. Organize experimental data/,
      }),
    );

    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenLastCalledWith([
        first,
        second,
      ]);
    });

    expect(screen.getByText('0 / 2 tasks')).toBeTruthy();
    expect(mockSetCompleted).not.toHaveBeenCalled();
  });

  it('marks an unfinished task complete from its circle and removes it from study selection', async () => {
    const task = savedTask();
    const onSelectionChange = jest.fn();

    mockFetch.mockResolvedValue([task]);
    mockSetCompleted.mockResolvedValueOnce(true);

    await render(
      <AssignmentMicrotasks
        assignment={assignment}
        onSelectionChange={onSelectionChange}
      />,
    );

    // Select the task for studying first.
    await fireEvent.press(
      await screen.findByRole('button', {
        name: /Step 1\. Organize experimental data/,
      }),
    );

    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenLastCalledWith([task]);
    });

    // The circle is a separate action: mark it completed.
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Mark Step 1 complete',
      }),
    );

    expect(mockSetCompleted).toHaveBeenCalledWith(
      assignment.id,
      'task-1',
      true,
    );

    expect(await screen.findByText('1 / 1 tasks')).toBeTruthy();
    expect(screen.getByText('All tasks done')).toBeTruthy();

    expect(
      screen.getByRole('button', {
        name: 'Mark Step 1 incomplete',
      }),
    ).toBeTruthy();

    // Completion removes it from the study-session selection.
    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenLastCalledWith([]);
    });
  });

  it('undoes completion after saving and leaves the task unselected', async () => {
    mockFetch.mockResolvedValue([
      savedTask({ completed: true }),
    ]);

    const onSelectionChange = jest.fn();

    await render(
      <AssignmentMicrotasks
        assignment={assignment}
        onSelectionChange={onSelectionChange}
      />,
    );

    expect(await screen.findByText('1 / 1 tasks')).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Mark Step 1 incomplete',
      }),
    );

    expect(mockSetCompleted).toHaveBeenCalledWith(
      assignment.id,
      'task-1',
      false,
    );

    expect(await screen.findByText('0 / 1 tasks')).toBeTruthy();

    expect(
      screen.getByRole('button', {
        name: /Step 1\. Organize experimental data/,
      }).props.accessibilityState.selected,
    ).toBe(false);

    await waitFor(() => {
      expect(onSelectionChange).toHaveBeenLastCalledWith([]);
    });
  });

  it('keeps completion and progress unchanged when undo fails, then allows retry', async () => {
    mockFetch.mockResolvedValue([
      savedTask({ completed: true }),
    ]);

    mockSetCompleted
      .mockRejectedValueOnce(new Error('Connection failed'))
      .mockResolvedValueOnce(false);

    await render(
      <AssignmentMicrotasks assignment={assignment} />,
    );

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Mark Step 1 incomplete',
      }),
    );

    expect(
      await screen.findByText(
        'Couldn’t undo completion. Please try again.',
      ),
    ).toBeTruthy();

    // The failed save must not change local completion.
    expect(screen.getByText('1 / 1 tasks')).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Mark Step 1 incomplete',
      }),
    );

    expect(await screen.findByText('0 / 1 tasks')).toBeTruthy();
    expect(mockSetCompleted).toHaveBeenCalledTimes(2);

    expect(
      screen.queryByText(
        'Couldn’t undo completion. Please try again.',
      ),
    ).toBeNull();
  });

  it('waits for an undo save before changing progress and blocks repeated taps', async () => {
    let finishSave!: (completed: boolean) => void;

    mockFetch.mockResolvedValue([
      savedTask({ completed: true }),
    ]);

    mockSetCompleted.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          finishSave = resolve;
        }),
    );

    await render(
      <AssignmentMicrotasks assignment={assignment} />,
    );

    const undoButton = await screen.findByRole('button', {
      name: 'Mark Step 1 incomplete',
    });

    await fireEvent.press(undoButton);

    // Progress stays completed until the database confirms the update.
    expect(screen.getByText('1 / 1 tasks')).toBeTruthy();

    expect(
      screen.getByRole('button', {
        name: 'Mark Step 1 incomplete',
      }).props.accessibilityState.busy,
    ).toBe(true);

    // A second press while saving must not start another request.
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Mark Step 1 incomplete',
      }),
    );

    expect(mockSetCompleted).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishSave(false);
    });

    expect(await screen.findByText('0 / 1 tasks')).toBeTruthy();
  });

  it('restores the saved completion state after reopening', async () => {
    const completedTask = savedTask({ completed: true });

    mockFetch.mockResolvedValueOnce([completedTask]);

    const firstScreen = await render(
      <AssignmentMicrotasks assignment={assignment} />,
    );

    expect(await screen.findByText('1 / 1 tasks')).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Mark Step 1 incomplete',
      }),
    );

    expect(await screen.findByText('0 / 1 tasks')).toBeTruthy();

    await firstScreen.unmount();

    // Simulate reopening after the saved value has changed.
    mockFetch.mockResolvedValueOnce([
      savedTask({ completed: false }),
    ]);

    await render(
      <AssignmentMicrotasks assignment={assignment} />,
    );

    expect(await screen.findByText('0 / 1 tasks')).toBeTruthy();

    expect(
      screen.getByRole('button', {
        name: 'Mark Step 1 complete',
      }),
    ).toBeTruthy();
  });
});
describe('unchecking a task on a completed assignment', () => {
  beforeEach(() => {
    mockSetAssignmentCompleted.mockClear();
  });

  it('unchecks the task and reopens the assignment', async () => {
    const onAssignmentReopened = jest.fn();

    mockFetch.mockResolvedValue([savedTask({ completed: true })]);
    mockSetCompleted.mockResolvedValueOnce(false);

    await render(
      <AssignmentMicrotasks
        assignment={{ ...assignment, completed: true }}
        onAssignmentReopened={onAssignmentReopened}
      />,
    );

    await fireEvent.press(await screen.findByRole('button', { name: 'Mark Step 1 incomplete' }));

    expect(mockSetCompleted).toHaveBeenCalledWith(assignment.id, 'task-1', false);
    await waitFor(() => expect(onAssignmentReopened).toHaveBeenCalledTimes(1));
    expect(mockSetAssignmentCompleted).toHaveBeenCalledWith(assignment.id, false);
  });

  it('leaves an open assignment alone when unchecking', async () => {
    mockFetch.mockResolvedValue([savedTask({ completed: true })]);
    mockSetCompleted.mockResolvedValueOnce(false);

    await render(<AssignmentMicrotasks assignment={assignment} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Mark Step 1 incomplete' }));

    await waitFor(() => expect(mockSetCompleted).toHaveBeenCalled());
    expect(mockSetAssignmentCompleted).not.toHaveBeenCalled();
  });
});

describe('completing the assignment from its microtasks (#197)', () => {
  // The database completes the assignment; the screen just updates.
  it('updates the screen once the last task is done', async () => {
    const onAssignmentCompleted = jest.fn();

    mockFetch.mockResolvedValue([
      savedTask(),
      savedTask({ id: 'task-2', title: 'Write the conclusion', position: 2, completed: true }),
    ]);
    mockSetCompleted.mockResolvedValueOnce(true);

    await render(
      <AssignmentMicrotasks
        assignment={{ ...assignment, dueAt: null }}
        onAssignmentCompleted={onAssignmentCompleted}
      />,
    );

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Mark Step 1 complete' }),
    );

    await waitFor(() => {
      expect(onAssignmentCompleted).toHaveBeenCalledTimes(1);
    });
  });

  it('leaves the assignment open while other tasks remain', async () => {
    mockFetch.mockResolvedValue([
      savedTask(),
      savedTask({ id: 'task-2', title: 'Write the conclusion', position: 2 }),
    ]);
    mockSetCompleted.mockResolvedValueOnce(true);

    const onAssignmentCompleted = jest.fn();

    await render(
      <AssignmentMicrotasks
        assignment={assignment}
        onAssignmentCompleted={onAssignmentCompleted}
      />,
    );

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Mark Step 1 complete' }),
    );

    expect(await screen.findByText('1 / 2 tasks')).toBeTruthy();
    expect(onAssignmentCompleted).not.toHaveBeenCalled();
  });
});

describe('automatic microtask generation', () => {
  it('does not generate tasks for a submitted assignment', async () => {
    await render(
      <AssignmentMicrotasks
        assignment={{ ...assignment, completed: true }}
      />,
    );

    expect(
      await screen.findByText('No microtasks available yet.'),
    ).toBeTruthy();

    expect(mockGenerate).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).toBeNull();
  });

  it('allows retry after automatic generation fails', async () => {
    mockGenerate
      .mockRejectedValueOnce(new Error('Connection failed'))
      .mockResolvedValueOnce({ status: 'ready', created: true });

    mockFetch
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([savedTask()]);

    await render(<AssignmentMicrotasks assignment={assignment} />);

    expect(
      await screen.findByText(
        'Couldn’t create microtasks. Please try again.',
      ),
    ).toBeTruthy();

    expect(mockGenerate).toHaveBeenCalledTimes(1);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Try again' }),
    );

    expect(
      await screen.findByText('Organize experimental data'),
    ).toBeTruthy();

    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  it('ignores an old generation result after switching assignments', async () => {
    let finishFirst!: (
      result: Awaited<ReturnType<typeof requestMicrotaskGeneration>>,
    ) => void;

    const secondAssignment = {
      ...assignment,
      id: 'assignment-2',
      title: 'Second assignment',
    };

    mockGenerate
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({ status: 'ready', created: true });

    mockFetch.mockImplementation(async (assignmentId) => {
      if (
        assignmentId === secondAssignment.id &&
        mockGenerate.mock.calls.some(
          ([id]) => id === secondAssignment.id,
        )
      ) {
        return [
          savedTask({
            id: 'second-task',
            assignmentId: secondAssignment.id,
            title: 'Review the second assignment',
          }),
        ];
      }

      return [];
    });

    const view = await render(
      <AssignmentMicrotasks assignment={assignment} />,
    );

    await screen.findByText('Creating microtasks…');

    await view.rerender(
      <AssignmentMicrotasks assignment={secondAssignment} />,
    );

    expect(
      await screen.findByText('Review the second assignment'),
    ).toBeTruthy();

    await act(async () => {
      finishFirst({ status: 'ready', created: true });
    });

    expect(
      screen.getByText('Review the second assignment'),
    ).toBeTruthy();

    expect(
      screen.queryByText('Organize experimental data'),
    ).toBeNull();

    expect(screen.queryByText('Creating microtasks…')).toBeNull();
    expect(mockGenerate).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });
});