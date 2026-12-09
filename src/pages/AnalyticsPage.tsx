import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Flame, Layers, PieChart as PieIcon, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTasks } from '../context/TaskContext';
import { addDaysISO, getTodayISO, isTaskOverdue } from '../utils/taskUtils';

type RangeOption = '7d' | '30d' | 'all';

export const AnalyticsPage: React.FC = () => {
  const { tasks, categories } = useTasks();
  const [range, setRange] = useState<RangeOption>('30d');
  const today = getTodayISO();

  const nonDeleted = useMemo(() => tasks.filter((t) => !t.deletedAt), [tasks]);

  const scopedTasks = useMemo(() => {
    if (range === 'all') return nonDeleted;
    const daysBack = range === '7d' ? 7 : 30;
    const cutoff = addDaysISO(today, -daysBack);
    return nonDeleted.filter((t) => t.createdAt.slice(0, 10) >= cutoff || (t.completedAt && t.completedAt.slice(0, 10) >= cutoff));
  }, [nonDeleted, range, today]);

  const summary = useMemo(() => {
    const total = scopedTasks.length;
    const completed = scopedTasks.filter((t) => t.status === 'completed').length;
    const pending = total - completed;
    const overdue = scopedTasks.filter((t) => isTaskOverdue(t, today)).length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, overdue, rate };
  }, [scopedTasks, today]);

  // Daily completion (last 14 days)
  const dailyData = useMemo(() => {
    const days = range === '7d' ? 7 : 14;
    const list: Array<{ date: string; completed: number; created: number }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const iso = addDaysISO(today, -i);
      const label = iso.slice(5); // MM-DD
      list.push({
        date: label,
        completed: nonDeleted.filter((t) => t.completedAt?.slice(0, 10) === iso).length,
        created: nonDeleted.filter((t) => t.createdAt.slice(0, 10) === iso).length,
      });
    }
    return list;
  }, [nonDeleted, range, today]);

  // Weekly productivity (last 4 weeks)
  const weeklyData = useMemo(() => {
    const weeks: Array<{ week: string; completed: number; total: number }> = [];
    for (let w = 3; w >= 0; w--) {
      const start = addDaysISO(today, -(w * 7 + 6));
      const end = addDaysISO(today, -(w * 7));
      const completed = nonDeleted.filter(
        (t) => t.completedAt && t.completedAt.slice(0, 10) >= start && t.completedAt.slice(0, 10) <= end
      ).length;
      const created = nonDeleted.filter(
        (t) => t.createdAt.slice(0, 10) >= start && t.createdAt.slice(0, 10) <= end
      ).length;
      weeks.push({
        week: w === 0 ? 'This Week' : `${w}w ago`,
        completed,
        total: created,
      });
    }
    return weeks;
  }, [nonDeleted, today]);

  // Monthly productivity (last 6 months)
  const monthlyData = useMemo(() => {
    const months: Array<{ month: string; completed: number }> = [];
    const now = new Date();
    for (let m = 5; m >= 0; m--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString(undefined, { month: 'short' });
      months.push({
        month: label,
        completed: nonDeleted.filter((t) => t.completedAt?.startsWith(ym)).length,
      });
    }
    return months;
  }, [nonDeleted]);

  // Completed vs Pending Donut
  const completionPie = useMemo(
    () => [
      { name: 'Completed', value: summary.completed, color: '#10B981' },
      { name: 'Pending', value: summary.pending, color: '#6366F1' },
    ],
    [summary]
  );

  // Category-wise distribution
  const categoryData = useMemo(() => {
    const counts = new Map<string, { name: string; count: number; color: string }>();
    for (const c of categories) {
      counts.set(c.id, { name: c.name, count: 0, color: c.color });
    }
    let uncat = 0;
    for (const t of scopedTasks) {
      if (t.categoryId && counts.has(t.categoryId)) {
        counts.get(t.categoryId)!.count += 1;
      } else {
        uncat += 1;
      }
    }
    const result = Array.from(counts.values()).filter((x) => x.count > 0);
    if (uncat > 0) result.push({ name: 'Uncategorized', count: uncat, color: '#94A3B8' });
    return result;
  }, [categories, scopedTasks]);

  // Priority-wise distribution
  const priorityData = useMemo(
    () => [
      {
        priority: 'Urgent',
        count: scopedTasks.filter((t) => t.priority === 'urgent').length,
        color: '#F43F5E',
      },
      {
        priority: 'High',
        count: scopedTasks.filter((t) => t.priority === 'high').length,
        color: '#F59E0B',
      },
      {
        priority: 'Medium',
        count: scopedTasks.filter((t) => t.priority === 'medium').length,
        color: '#0EA5E9',
      },
      {
        priority: 'Low',
        count: scopedTasks.filter((t) => t.priority === 'low').length,
        color: '#64748B',
      },
    ],
    [scopedTasks]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Productivity Analytics</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Real-time insights computed from your tasks, deadlines, and completion history.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { key: '7d', label: '7 Days' },
              { key: '30d', label: '30 Days' },
              { key: 'all', label: 'All Time' },
            ] as Array<{ key: RangeOption; label: string }>
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setRange(opt.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                range === opt.key
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Completion Rate <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{summary.rate}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Completed Tasks <Flame className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{summary.completed}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Pending Tasks <Layers className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{summary.pending}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Overdue Tasks <TrendingUp className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{summary.overdue}</p>
        </div>
      </div>

      {nonDeleted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <BarChart3 className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <h3 className="mt-3 text-base font-semibold">No task data yet</h3>
          <p className="mt-1 text-sm text-slate-500">
            Create and complete tasks to unlock interactive productivity trends and breakdowns.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Daily Completion & Trend */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold mb-4">Daily Task Completion & Trend</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="compGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="#4F46E5"
                    fillOpacity={1}
                    fill="url(#compGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="#0EA5E9"
                    fillOpacity={0.1}
                    fill="#0EA5E9"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Completed vs Pending */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 mb-4">
              <PieIcon className="h-4 w-4 text-indigo-500" />
              <h2 className="text-sm font-bold">Completed vs Pending</h2>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={completionPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={4}
                  >
                    {completionPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Weekly Productivity */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold mb-4">Weekly Productivity (Last 4 Weeks)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="total" name="Created" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Monthly Productivity */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold mb-4">Monthly Productivity (6 Months)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="completed" name="Completed Tasks" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Category-wise Distribution */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold mb-4">Category-wise Distribution</h2>
            {categoryData.length === 0 ? (
              <p className="py-20 text-center text-xs text-slate-500">No tasks in selected range.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={90} />
                    <Tooltip />
                    <Bar dataKey="count" name="Tasks" radius={[0, 6, 6, 0]}>
                      {categoryData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Priority-wise Distribution */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold mb-4">Priority-wise Distribution</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="priority" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Tasks" radius={[6, 6, 0, 0]}>
                    {priorityData.map((entry) => (
                      <Cell key={entry.priority} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
