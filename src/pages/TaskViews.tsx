import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TaskListSection } from '../components/TaskListSection';
import { useTasks } from '../context/TaskContext';
import { getTodayISO, isTaskOverdue } from '../utils/taskUtils';

export const MyDayPage: React.FC = () => {
  const { tasks } = useTasks();
  const today = getTodayISO();

  const myDayTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.deletedAt &&
          !t.isArchived &&
          (t.isMyDay || t.dueDate === today)
      ),
    [tasks, today]
  );

  return (
    <TaskListSection
      title="My Day"
      subtitle={`Focused tasks for ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}`}
      sourceTasks={myDayTasks}
      defaultTaskOverrides={{ isMyDay: true, dueDate: today }}
      emptyTitle="Plan your day"
      emptyDescription="Tasks due today or marked as My Day appear here so you can focus without distractions."
    />
  );
};

export const AllTasksPage: React.FC = () => {
  const { tasks } = useTasks();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || searchParams.get('filter') || 'all';
  const [tab, setTab] = useState<'all' | 'pending' | 'overdue' | 'archived' | 'trash'>(
    (['all', 'pending', 'overdue', 'archived', 'trash'].includes(initialTab)
      ? initialTab
      : 'all') as 'all' | 'pending' | 'overdue' | 'archived' | 'trash'
  );

  const today = getTodayISO();

  const filteredByTab = useMemo(() => {
    switch (tab) {
      case 'pending':
        return tasks.filter((t) => !t.deletedAt && !t.isArchived && t.status !== 'completed');
      case 'overdue':
        return tasks.filter((t) => isTaskOverdue(t, today));
      case 'archived':
        return tasks.filter((t) => !t.deletedAt && t.isArchived);
      case 'trash':
        return tasks.filter((t) => Boolean(t.deletedAt));
      case 'all':
      default:
        return tasks.filter((t) => !t.deletedAt && !t.isArchived);
    }
  }, [tasks, tab, today]);

  const tabOptions: Array<{ key: typeof tab; label: string }> = [
    { key: 'all', label: 'All Active' },
    { key: 'pending', label: 'Pending' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'archived', label: 'Archived' },
    { key: 'trash', label: 'Recently Deleted' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {tabOptions.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setTab(opt.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === opt.key
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <TaskListSection
        title={
          tab === 'all'
            ? 'All Tasks'
            : tab === 'pending'
            ? 'Pending Tasks'
            : tab === 'overdue'
            ? 'Overdue Tasks'
            : tab === 'archived'
            ? 'Archived Tasks'
            : 'Recently Deleted (Trash)'
        }
        subtitle={
          tab === 'trash'
            ? 'Restore deleted tasks or permanently erase them.'
            : 'Manage, filter, sort, and organize your tasks.'
        }
        sourceTasks={filteredByTab}
        isTrashView={tab === 'trash'}
        hideStatusFilter={tab === 'pending'}
        emptyTitle={tab === 'trash' ? 'Trash is empty' : 'No matching tasks'}
        emptyDescription={
          tab === 'trash'
            ? 'Deleted tasks stay here until you restore them or empty trash.'
            : 'Create a task to get started.'
        }
      />
    </div>
  );
};

export const UpcomingPage: React.FC = () => {
  const { tasks } = useTasks();
  const today = getTodayISO();

  const upcomingTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.deletedAt &&
          !t.isArchived &&
          t.status !== 'completed' &&
          t.dueDate !== null &&
          t.dueDate >= today
      ),
    [tasks, today]
  );

  return (
    <TaskListSection
      title="Upcoming Tasks"
      subtitle="Stay ahead of deadlines scheduled for today and upcoming days."
      sourceTasks={upcomingTasks}
      emptyTitle="No upcoming deadlines"
      emptyDescription="Schedule tasks with due dates to track your upcoming pipeline."
    />
  );
};

export const ImportantPage: React.FC = () => {
  const { tasks } = useTasks();

  const importantTasks = useMemo(
    () => tasks.filter((t) => !t.deletedAt && !t.isArchived && t.isImportant),
    [tasks]
  );

  return (
    <TaskListSection
      title="Important Tasks"
      subtitle="High-impact starred tasks prioritized for your attention."
      sourceTasks={importantTasks}
      defaultTaskOverrides={{ isImportant: true }}
      emptyTitle="No starred tasks"
      emptyDescription="Star any task to highlight it here as Important."
    />
  );
};

export const CompletedPage: React.FC = () => {
  const { tasks } = useTasks();

  const completedTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.deletedAt && t.status === 'completed')
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')),
    [tasks]
  );

  return (
    <TaskListSection
      title="Completed Tasks"
      subtitle="Review recently completed tasks and milestones."
      sourceTasks={completedTasks}
      hideStatusFilter
      emptyTitle="No completed tasks yet"
      emptyDescription="Tasks you finish will appear here so you can review your progress."
    />
  );
};
