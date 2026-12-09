import type {
  DateFormatOption,
  Priority,
  Recurrence,
  Task,
  TaskFilterState,
  TaskStatus,
  TimeFormatOption,
} from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function isTaskOverdue(task: Task, todayISO = getTodayISO()): boolean {
  if (task.deletedAt || task.isArchived || task.status === 'completed' || !task.dueDate) {
    return false;
  }
  if (task.dueDate < todayISO) return true;
  if (task.dueDate === todayISO && task.dueTime) {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return task.dueTime < hhmm;
  }
  return false;
}

export function formatDateDisplay(dateISO: string | null, format: DateFormatOption = 'YYYY-MM-DD'): string {
  if (!dateISO) return '';
  const parts = dateISO.split('-');
  if (parts.length !== 3) return dateISO;
  const [y, m, d] = parts;
  if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (format === 'DD/MM/YYYY') return `${d}/${m}/${y}`;
  return `${y}-${m}-${d}`;
}

export function formatTimeDisplay(timeStr: string | null, format: TimeFormatOption = '12h'): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const hour = Number(hStr);
  if (Number.isNaN(hour)) return timeStr;
  if (format === '24h') return `${String(hour).padStart(2, '0')}:${mStr ?? '00'}`;
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 || 12;
  return `${h12}:${mStr ?? '00'} ${period}`;
}

export function formatRelativeDateLabel(dateISO: string | null, dateFormat: DateFormatOption = 'YYYY-MM-DD'): string {
  if (!dateISO) return 'No due date';
  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const yesterday = addDaysISO(today, -1);
  if (dateISO === today) return 'Today';
  if (dateISO === tomorrow) return 'Tomorrow';
  if (dateISO === yesterday) return 'Yesterday';
  return formatDateDisplay(dateISO, dateFormat);
}

export const PRIORITY_META: Record<
  Priority,
  { label: string; rank: number; badgeClass: string; dotClass: string }
> = {
  urgent: {
    label: 'Urgent',
    rank: 4,
    badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    dotClass: 'bg-rose-500',
  },
  high: {
    label: 'High',
    rank: 3,
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    dotClass: 'bg-amber-500',
  },
  medium: {
    label: 'Medium',
    rank: 2,
    badgeClass: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    dotClass: 'bg-sky-500',
  },
  low: {
    label: 'Low',
    rank: 1,
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  },
};

export const STATUS_META: Record<TaskStatus, { label: string; badgeClass: string }> = {
  not_started: {
    label: 'Not Started',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  on_hold: {
    label: 'On Hold',
    badgeClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
};

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  none: 'Does not repeat',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

export const DEFAULT_FILTER_STATE: TaskFilterState = {
  search: '',
  categoryId: 'all',
  priority: 'all',
  status: 'all',
  dueDateFilter: 'all',
  overdueOnly: false,
  tagId: 'all',
  sortBy: 'manual',
};

export function filterAndSortTasks(tasks: Task[], filters: TaskFilterState): Task[] {
  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const weekEnd = addDaysISO(today, 7);
  const q = filters.search.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (q) {
      const inTitle = task.title.toLowerCase().includes(q);
      const inDesc = task.description.toLowerCase().includes(q);
      const inTags = task.tags.some((t) => t.name.toLowerCase().includes(q));
      if (!inTitle && !inDesc && !inTags) return false;
    }

    if (filters.categoryId !== 'all') {
      if (filters.categoryId === 'uncategorized') {
        if (task.categoryId !== null) return false;
      } else if (task.categoryId !== filters.categoryId) {
        return false;
      }
    }

    if (filters.priority !== 'all' && task.priority !== filters.priority) {
      return false;
    }

    if (filters.status !== 'all') {
      if (filters.status === 'pending') {
        if (task.status === 'completed') return false;
      } else if (filters.status === 'done') {
        if (task.status !== 'completed') return false;
      } else if (task.status !== filters.status) {
        return false;
      }
    }

    if (filters.tagId !== 'all' && !task.tags.some((t) => t.id === filters.tagId)) {
      return false;
    }

    if (filters.overdueOnly && !isTaskOverdue(task, today)) {
      return false;
    }

    if (filters.dueDateFilter !== 'all') {
      if (filters.dueDateFilter === 'today' && task.dueDate !== today) return false;
      if (filters.dueDateFilter === 'tomorrow' && task.dueDate !== tomorrow) return false;
      if (filters.dueDateFilter === 'this_week') {
        if (!task.dueDate || task.dueDate < today || task.dueDate > weekEnd) return false;
      }
      if (filters.dueDateFilter === 'no_date' && task.dueDate !== null) return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    // Pinned tasks always float to top unless sorting explicitly by something else? Keep pinned at top!
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;

    switch (filters.sortBy) {
      case 'newest':
        return b.createdAt.localeCompare(a.createdAt);
      case 'oldest':
        return a.createdAt.localeCompare(b.createdAt);
      case 'due_date': {
        if (!a.dueDate && !b.dueDate) return a.sortOrder - b.sortOrder;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        return (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99');
      }
      case 'priority': {
        const diff = PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank;
        return diff !== 0 ? diff : a.sortOrder - b.sortOrder;
      }
      case 'alphabetical':
        return a.title.localeCompare(b.title);
      case 'manual':
      default:
        return a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt);
    }
  });

  return sorted;
}

export function computeNextRecurringDate(currentDue: string | null, recurrence: Recurrence): string | null {
  if (recurrence === 'none') return null;
  const base = currentDue ? new Date(`${currentDue}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return null;
  if (recurrence === 'daily') base.setDate(base.getDate() + 1);
  if (recurrence === 'weekly') base.setDate(base.getDate() + 7);
  if (recurrence === 'monthly') base.setMonth(base.getMonth() + 1);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
}
