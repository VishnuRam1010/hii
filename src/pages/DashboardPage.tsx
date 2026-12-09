import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ListTodo,
  Plus,
  Sun,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TaskModal } from '../components/TaskModal';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import {
  PRIORITY_META,
  addDaysISO,
  formatRelativeDateLabel,
  getTodayISO,
  isTaskOverdue,
} from '../utils/taskUtils';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export const DashboardPage: React.FC = () => {
  const { user, settings } = useAuth();
  const { tasks, activities, toggleComplete } = useTasks();
  const [modalOpen, setModalOpen] = useState(false);

  const today = getTodayISO();

  const stats = useMemo(() => {
    const active = tasks.filter((t) => !t.deletedAt && !t.isArchived);
    const completed = active.filter((t) => t.status === 'completed');
    const pending = active.filter((t) => t.status !== 'completed');
    const overdue = active.filter((t) => isTaskOverdue(t, today));
    const todays = active.filter((t) => (t.isMyDay || t.dueDate === today) && t.status !== 'completed');
    const upcoming = active
      .filter((t) => t.status !== 'completed' && t.dueDate && t.dueDate >= today)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
      .slice(0, 5);

    const completionPct = active.length > 0 ? Math.round((completed.length / active.length) * 100) : 0;

    return {
      total: active.length,
      completedCount: completed.length,
      pendingCount: pending.length,
      overdueCount: overdue.length,
      todays,
      upcoming,
      completionPct,
    };
  }, [tasks, today]);

  const weeklyChartData = useMemo(() => {
    const days: Array<{ day: string; completed: number; created: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const iso = addDaysISO(today, -i);
      const dt = new Date(`${iso}T00:00:00`);
      const label = dt.toLocaleDateString(undefined, { weekday: 'short' });
      const completedCount = tasks.filter(
        (t) => !t.deletedAt && t.completedAt && t.completedAt.slice(0, 10) === iso
      ).length;
      const createdCount = tasks.filter(
        (t) => !t.deletedAt && t.createdAt.slice(0, 10) === iso
      ).length;
      days.push({ day: label, completed: completedCount, created: createdCount });
    }
    return days;
  }, [tasks, today]);

  const statCards = [
    {
      label: 'Total Tasks',
      value: stats.total,
      icon: ListTodo,
      color: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
      to: '/tasks',
    },
    {
      label: 'Completed',
      value: stats.completedCount,
      icon: CheckCircle2,
      color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
      to: '/completed',
    },
    {
      label: 'Pending',
      value: stats.pendingCount,
      icon: Clock,
      color: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
      to: '/tasks',
    },
    {
      label: 'Overdue',
      value: stats.overdueCount,
      icon: AlertTriangle,
      color: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
      to: '/tasks?tab=overdue',
    },
  ];

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            {todayFormatted}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {getGreeting()}, {user?.name?.split(' ')[0] ?? 'there'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            You have {stats.todays.length} task{stats.todays.length === 1 ? '' : 's'} focused for today
            {stats.overdueCount > 0 ? ` and ${stats.overdueCount} overdue needing attention.` : '.'}
          </p>
        </div>

        <div className="flex items-center gap-4">
          {/* Overall Completion Ring */}
          <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-800/70">
            <div className="relative h-12 w-12">
              <svg className="h-12 w-12 -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  fill="none"
                  className="stroke-slate-200 dark:stroke-slate-700"
                  strokeWidth="3.5"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  fill="none"
                  className="stroke-indigo-600 dark:stroke-indigo-400 transition-all duration-500"
                  strokeWidth="3.5"
                  strokeDasharray={`${(stats.completionPct * 97.4) / 100} 97.4`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">
                {stats.completionPct}%
              </span>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Completion</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {stats.completedCount} of {stats.total} done
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
          >
            <Plus className="h-4 w-4" /> New Task
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-900"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{card.label}</span>
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {card.value}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Main Grid: Today's Tasks + Weekly Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Focus */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Sun className="h-4 w-4 text-amber-500" />
              <h2 className="text-base font-bold">Today's Tasks</h2>
            </div>
            <Link
              to="/my-day"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {stats.todays.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">No tasks scheduled for today</p>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="mt-2 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                + Plan a task for today
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {stats.todays.slice(0, 6).map((task) => (
                <div
                  key={task.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <button
                    type="button"
                    onClick={() => toggleComplete(task)}
                    aria-label={`Complete ${task.title}`}
                    className="h-4 w-4 shrink-0 rounded-full border-2 border-slate-300 hover:border-indigo-500 dark:border-slate-600"
                  />
                  <span className="flex-1 truncate text-sm font-medium">{task.title}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${PRIORITY_META[task.priority].badgeClass}`}
                  >
                    {PRIORITY_META[task.priority].label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Weekly Productivity Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold">Weekly Productivity Overview</h2>
            </div>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Full Analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgba(148,163,184,0.2)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="created" name="Created" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#4F46E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Upcoming Deadlines + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Deadlines */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-500" />
              <h2 className="text-base font-bold">Upcoming Deadlines</h2>
            </div>
            <Link
              to="/upcoming"
              className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              See schedule
            </Link>
          </div>

          {stats.upcoming.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No upcoming deadlines scheduled.</p>
          ) : (
            <div className="space-y-2.5">
              {stats.upcoming.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 dark:border-slate-800"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate text-sm font-medium">{task.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatRelativeDateLabel(task.dueDate, settings?.dateFormat)}
                      {task.dueTime ? ` at ${task.dueTime}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${PRIORITY_META[task.priority].badgeClass}`}
                  >
                    {PRIORITY_META[task.priority].label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="h-4 w-4 text-emerald-500" />
            <h2 className="text-base font-bold">Recent Activity</h2>
          </div>

          {activities.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Your task activity timeline will appear here.
            </p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {activities.slice(0, 10).map((act) => (
                <div key={act.id} className="flex items-start gap-3 text-xs">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{act.details}</p>
                    <p className="text-slate-400">
                      {new Date(act.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <TaskModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
};
