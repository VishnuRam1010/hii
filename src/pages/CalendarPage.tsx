import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { TaskModal } from '../components/TaskModal';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import type { Task } from '../types';
import {
  PRIORITY_META,
  addDaysISO,
  formatDateDisplay,
  formatTimeDisplay,
  getTodayISO,
  isTaskOverdue,
} from '../utils/taskUtils';

type CalendarViewMode = 'month' | 'week' | 'day';

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CalendarPage: React.FC = () => {
  const { settings } = useAuth();
  const { tasks, categories, toggleComplete } = useTasks();

  const today = getTodayISO();
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [cursorDate, setCursorDate] = useState<string>(today);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [modalDueDate, setModalDueDate] = useState<string>(today);

  const weekStartsMonday = settings?.weekStart !== 'sunday';

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.deletedAt && !t.isArchived),
    [tasks]
  );

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of activeTasks) {
      if (!t.dueDate) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [activeTasks]);

  const monthGridDays = useMemo(() => {
    const [y, m] = cursorDate.split('-').map(Number);
    const firstOfMonth = new Date(y, m - 1, 1);
    const firstDayIdx = firstOfMonth.getDay(); // 0=Sun..6=Sat
    const offset = weekStartsMonday ? (firstDayIdx === 0 ? 6 : firstDayIdx - 1) : firstDayIdx;
    const gridStart = new Date(y, m - 1, 1 - offset);
    const days: Array<{ iso: string; dayNum: number; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      days.push({
        iso: toISODate(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === m - 1,
      });
    }
    return days;
  }, [cursorDate, weekStartsMonday]);

  const weekDays = useMemo(() => {
    const [y, m, day] = cursorDate.split('-').map(Number);
    const d = new Date(y, m - 1, day);
    const dayIdx = d.getDay();
    const offset = weekStartsMonday ? (dayIdx === 0 ? 6 : dayIdx - 1) : dayIdx;
    const start = new Date(y, m - 1, day - offset);
    return Array.from({ length: 7 }, (_, i) => {
      const cur = new Date(start);
      cur.setDate(start.getDate() + i);
      return {
        iso: toISODate(cur),
        label: cur.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
      };
    });
  }, [cursorDate, weekStartsMonday]);

  const weekdayHeaders = weekStartsMonday
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const navigatePeriod = (dir: -1 | 1) => {
    const [y, m, d] = cursorDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (viewMode === 'month') dt.setMonth(dt.getMonth() + dir);
    else if (viewMode === 'week') dt.setDate(dt.getDate() + dir * 7);
    else dt.setDate(dt.getDate() + dir);
    const nextIso = toISODate(dt);
    setCursorDate(nextIso);
    if (viewMode === 'day') setSelectedDate(nextIso);
  };

  const cursorLabel = useMemo(() => {
    const [y, m, d] = cursorDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (viewMode === 'month') {
      return dt.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
    if (viewMode === 'week') {
      return `Week of ${weekDays[0]?.label ?? ''}`;
    }
    return dt.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }, [cursorDate, viewMode, weekDays]);

  const selectedDayTasks = useMemo(() => {
    const list = tasksByDate.get(selectedDate) ?? [];
    return [...list].sort((a, b) => (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99'));
  }, [tasksByDate, selectedDate]);

  const openCreateForDate = (dateIso: string) => {
    setEditingTask(null);
    setModalDueDate(dateIso);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar & Schedule</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Visualize deadlines across monthly, weekly, and daily timelines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['month', 'week', 'day'] as CalendarViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  viewMode === m
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openCreateForDate(selectedDate)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add on {formatDateDisplay(selectedDate, settings?.dateFormat)}
          </button>
        </div>
      </div>

      {/* Navigation Bar */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigatePeriod(-1)}
            aria-label="Previous"
            className="rounded-xl border border-slate-200 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCursorDate(today);
              setSelectedDate(today);
            }}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigatePeriod(1)}
            aria-label="Next"
            className="rounded-xl border border-slate-200 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <h2 className="text-sm sm:text-base font-bold">{cursorLabel}</h2>

        <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Overdue
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-indigo-500" /> Upcoming
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Done
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Calendar Grid Area */}
        <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {viewMode === 'month' && (
            <div>
              <div className="grid grid-cols-7 gap-1 mb-2">
                {weekdayHeaders.map((day) => (
                  <div key={day} className="py-1.5 text-center text-xs font-semibold text-slate-400">
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {monthGridDays.map((cell) => {
                  const dayTasks = tasksByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === today;
                  const isSelected = cell.iso === selectedDate;
                  const hasOverdue = dayTasks.some((t) => isTaskOverdue(t, today));

                  return (
                    <div
                      key={cell.iso}
                      onClick={() => setSelectedDate(cell.iso)}
                      className={`min-h-[86px] sm:min-h-[96px] cursor-pointer rounded-xl border p-1.5 transition ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                          : hasOverdue
                          ? 'border-rose-200 bg-rose-50/20 dark:border-rose-900/50'
                          : 'border-slate-100 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                      } ${!cell.inMonth ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                            isToday
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {dayTasks.length > 0 && (
                          <span className="text-[10px] font-semibold text-slate-400">{dayTasks.length}</span>
                        )}
                      </div>

                      <div className="mt-1 space-y-1">
                        {dayTasks.slice(0, 2).map((t) => {
                          const overdue = isTaskOverdue(t, today);
                          return (
                            <div
                              key={t.id}
                              className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                t.status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-700 line-through dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : overdue
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                              }`}
                            >
                              {t.title}
                            </div>
                          );
                        })}
                        {dayTasks.length > 2 && (
                          <div className="text-[10px] font-medium text-slate-400 px-1">
                            +{dayTasks.length - 2} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekDays.map((wd) => {
                const dayTasks = tasksByDate.get(wd.iso) ?? [];
                const isSelected = wd.iso === selectedDate;
                return (
                  <div
                    key={wd.iso}
                    onClick={() => setSelectedDate(wd.iso)}
                    className={`min-h-[240px] cursor-pointer rounded-xl border p-2.5 transition ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20'
                        : 'border-slate-100 dark:border-slate-800'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                      <span
                        className={`text-xs font-bold ${
                          wd.iso === today ? 'text-indigo-600 dark:text-indigo-400' : ''
                        }`}
                      >
                        {wd.label}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCreateForDate(wd.iso);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {dayTasks.map((t) => (
                        <div
                          key={t.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTask(t);
                            setModalOpen(true);
                          }}
                          className={`rounded-lg border p-2 text-xs ${
                            t.status === 'completed'
                              ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700 line-through dark:border-emerald-900 dark:bg-emerald-950/40'
                              : isTaskOverdue(t, today)
                              ? 'border-rose-200 bg-rose-50/60 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40'
                              : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                          }`}
                        >
                          <p className="font-semibold truncate">{t.title}</p>
                          {t.dueTime && (
                            <p className="text-[10px] opacity-75">
                              {formatTimeDisplay(t.dueTime, settings?.timeFormat)}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">
                  Daily Schedule · {formatDateDisplay(cursorDate, settings?.dateFormat)}
                </h3>
                <button
                  type="button"
                  onClick={() => openCreateForDate(cursorDate)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Task
                </button>
              </div>
              {(tasksByDate.get(cursorDate) ?? []).length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  No tasks scheduled for this date.
                </p>
              ) : (
                <div className="space-y-2">
                  {(tasksByDate.get(cursorDate) ?? []).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleComplete(t)}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            t.status === 'completed'
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {t.status === 'completed' && <Check className="h-3 w-3" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            onClick={() => {
                              setEditingTask(t);
                              setModalOpen(true);
                            }}
                            className={`cursor-pointer truncate text-sm font-semibold ${
                              t.status === 'completed' ? 'line-through text-slate-400' : ''
                            }`}
                          >
                            {t.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            {t.dueTime ? formatTimeDisplay(t.dueTime, settings?.timeFormat) : 'All day'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium ${PRIORITY_META[t.priority].badgeClass}`}
                      >
                        {PRIORITY_META[t.priority].label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Date Agenda Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold">
                {selectedDate === today
                  ? 'Today'
                  : selectedDate === addDaysISO(today, 1)
                  ? 'Tomorrow'
                  : formatDateDisplay(selectedDate, settings?.dateFormat)}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => openCreateForDate(selectedDate)}
              className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
            >
              + New
            </button>
          </div>

          {selectedDayTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <p className="text-xs text-slate-500">No tasks due on this date.</p>
              <button
                type="button"
                onClick={() => openCreateForDate(selectedDate)}
                className="mt-2 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Create task for {formatDateDisplay(selectedDate, settings?.dateFormat)}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedDayTasks.map((t) => {
                const cat = categories.find((c) => c.id === t.categoryId);
                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleComplete(t)}
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                          t.status === 'completed'
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {t.status === 'completed' && <Check className="h-2.5 w-2.5" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <p
                          onClick={() => {
                            setEditingTask(t);
                            setModalOpen(true);
                          }}
                          className={`cursor-pointer text-sm font-semibold ${
                            t.status === 'completed' ? 'line-through text-slate-400' : ''
                          }`}
                        >
                          {t.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          {t.dueTime && <span>{formatTimeDisplay(t.dueTime, settings?.timeFormat)}</span>}
                          {cat && (
                            <span className="inline-flex items-center gap-1">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cat.color }} />
                              {cat.name}
                            </span>
                          )}
                          {isTaskOverdue(t, today) && (
                            <span className="font-semibold text-rose-600">Overdue</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <TaskModal
        open={modalOpen}
        editingTask={editingTask}
        initialOverrides={{ dueDate: modalDueDate }}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
      />
    </div>
  );
};
