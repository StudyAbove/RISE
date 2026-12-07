import { useState } from 'react';
import { Text, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Assignment } from '../../../repositories/assignmentsRepository';
import {
  AssignmentClassFilter,
  assignmentClassKey,
} from '../components/AssignmentClassFilter';

function assignment(
  id: string,
  courseId: string,
  courseCode: string,
): Assignment {
  return {
    id,
    title: `${courseCode} assignment`,
    description: null,
    dueAt: null,
    completed: false,
    source: 'canvas',
    courseId,
    courseName: courseCode,
    courseCode,
    courseColor: 'green',
    courseTint: 'white',
    pointsPossible: null,
    htmlUrl: null,
    estimatedMinutes: null,
    kind: null,
  };
}

const assignments = [
  assignment('a', 'biology', 'BIO 200'),
  assignment('b', 'computer-science', 'CECS 491B'),
  assignment('c', 'history', 'HIST 110'),
];

function FilterExample() {
  const [selected, setSelected] = useState<string[] | null>(null);

  const visible = assignments.filter(
    (item) =>
      selected === null || selected.includes(assignmentClassKey(item)),
  );

  return (
    <View>
      <AssignmentClassFilter
        assignments={assignments}
        selectedKeys={selected}
        onChange={setSelected}
      />
      {visible.map((item) => (
        <Text key={item.id}>{item.title}</Text>
      ))}
    </View>
  );
}

async function openFilter() {
  await fireEvent.press(
    screen.getByRole('button', { name: 'Filter assignments by class' }),
  );
}

async function applyFilter() {
  await fireEvent.press(
    screen.getByRole('button', { name: 'Show assignments' }),
  );
}

describe('Assignment class filter', () => {
  it('shows every class by default', async () => {
    await render(<FilterExample />);

    for (const item of assignments) {
      expect(screen.getByText(item.title)).toBeOnTheScreen();
    }
  });

  it('applies a single class selection', async () => {
    await render(<FilterExample />);
    await openFilter();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'All classes' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'BIO 200' }));
    await applyFilter();

    expect(screen.getByText('BIO 200 assignment')).toBeOnTheScreen();
    expect(screen.queryByText('CECS 491B assignment')).toBeNull();
    expect(screen.queryByText('HIST 110 assignment')).toBeNull();
    expect(screen.getByText('1 class selected')).toBeOnTheScreen();
  });

  it('allows several classes and waits until Apply is pressed', async () => {
    await render(<FilterExample />);
    await openFilter();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'HIST 110' }));

    // Draft selections do not change the list yet.
    expect(screen.getByText('HIST 110 assignment')).toBeOnTheScreen();

    await applyFilter();

    expect(screen.getByText('BIO 200 assignment')).toBeOnTheScreen();
    expect(screen.getByText('CECS 491B assignment')).toBeOnTheScreen();
    expect(screen.queryByText('HIST 110 assignment')).toBeNull();
    expect(screen.getByText('2 classes selected')).toBeOnTheScreen();
  });

  it('discards unapplied changes when closed', async () => {
    await render(<FilterExample />);
    await openFilter();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'BIO 200' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Close class filter' }),
    );

    expect(screen.getByText('BIO 200 assignment')).toBeOnTheScreen();

    await openFilter();

    expect(
      screen.getByRole('checkbox', { name: 'BIO 200' }),
    ).toBeChecked();
  });

  it('resets an applied filter to all classes', async () => {
    await render(<FilterExample />);
    await openFilter();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'HIST 110' }));
    await applyFilter();

    expect(screen.queryByText('HIST 110 assignment')).toBeNull();

    await openFilter();
    await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
    await applyFilter();

    for (const item of assignments) {
      expect(screen.getByText(item.title)).toBeOnTheScreen();
    }
    expect(screen.getByText('All classes')).toBeOnTheScreen();
  });

  it('prevents applying an empty selection', async () => {
    await render(<FilterExample />);
    await openFilter();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'All classes' }));

    expect(
      screen.getByRole('button', { name: 'Show assignments' }),
    ).toBeDisabled();
    expect(screen.getByText('Select at least one class.')).toBeOnTheScreen();
  });

  it('keeps classes with matching labels separate by their IDs', () => {
    const first = assignment('first', 'section-one', 'BIO 200');
    const second = assignment('second', 'section-two', 'BIO 200');

    expect(assignmentClassKey(first)).not.toBe(assignmentClassKey(second));
  });
});