import assert from 'node:assert/strict';
import test from 'node:test';
import type { Task } from '../../src/types/index.ts';
import {
  DEFAULT_FILTER_STATE,
  computeNextRecurringDate,
  filterAndSortTasks,
  isTaskOverdue,
} from '../../src/utils/taskUtils.ts';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: '1',
    userId: 'u1',
    title: 'Sample',
    description: '',
    dueDate: null,
    dueTime: null,
    priority: 'medium',
    status: 'not_started',
    categoryId: null,
    recurrence: 'none',
    isImportant: false,
    isPinned: false,
    isArchived: false,
    isMyDay: false,
    sortOrder: 0,
    completedAt: null,
    deletedAt: null,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    tags: [],
    subtasks: [],
    reminders: [],
    ...overrides,
  };
}

test('filterAndSortTasks filters by search, priority, tags and keeps pinned tasks first', () => {
  const tasks: Task[] = [
    makeTask({ id: 'a', title: 'Low priority task', priority: 'low', sortOrder: 0 }),
    makeTask({
      id: 'b',
      title: 'Urgent sprint deliverable',
      priority: 'urgent',
      isPinned: true,
      sortOrder: 1,
      tags: [{ id: 't1', userId: 'u1', name: 'release', color: '#000', createdAt: '' }],
    }),
    makeTask({ id: 'c', title: 'Medium task', priority: 'medium', sortOrder: 2 }),
  ];

  const byTagSearch = filterAndSortTasks(tasks, { ...DEFAULT_FILTER_STATE, search: 'release' });
  assert.equal(byTagSearch.length, 1);
  assert.equal(byTagSearch[0].id, 'b');

  const sortedByAlpha = filterAndSortTasks(tasks, { ...DEFAULT_FILTER_STATE, sortBy: 'alphabetical' });
  assert.equal(sortedByAlpha[0].id, 'b'); // pinned floats to top
});

test('isTaskOverdue detects past due dates for incomplete tasks', () => {
  const overdue = makeTask({ dueDate: '2026-12-01', status: 'in_progress' });
  const completed = makeTask({ dueDate: '2026-12-01', status: 'completed' });
  assert.equal(isTaskOverdue(overdue, '2026-12-09'), true);
  assert.equal(isTaskOverdue(completed, '2026-12-09'), false);
});

test('computeNextRecurringDate computes daily, weekly, monthly dates', () => {
  assert.equal(computeNextRecurringDate('2026-12-09', 'daily'), '2026-12-10');
  assert.equal(computeNextRecurringDate('2026-12-09', 'weekly'), '2026-12-16');
  assert.equal(computeNextRecurringDate('2026-12-09', 'monthly'), '2027-01-09');
});
