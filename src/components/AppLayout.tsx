import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Star,
  Sun,
  CalendarClock,
  X,
  Check,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import { getTodayISO, isTaskOverdue } from '../utils/taskUtils';
import { TaskModal } from './TaskModal';

export const AppLayout: React.FC = () => {
  const { user, settings, logout, updateSettings } = useAuth();
  const { tasks, dueReminders, dismissReminder } = useTasks();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const counts = useMemo(() => {
    const today = getTodayISO();
    const active = tasks.filter((t) => !t.deletedAt && !t.isArchived);
    return {
      myDay: active.filter((t) => t.status !== 'completed' && (t.isMyDay || t.dueDate === today)).length,
      all: active.length,
      upcoming: active.filter((t) => t.status !== 'completed' && t.dueDate && t.dueDate > today).length,
      important: active.filter((t) => t.status !== 'completed' && t.isImportant).length,
      completed: active.filter((t) => t.status === 'completed').length,
      overdue: active.filter((t) => isTaskOverdue(t, today)),
    };
  }, [tasks]);

  const totalAlerts = dueReminders.length + (settings?.overdueDigestEnabled ? counts.overdue.length : 0);

  const toggleTheme = () => {
    const current = settings?.theme ?? 'system';
    const next = current === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: 0 },
    { to: '/my-day', label: 'My Day', icon: Sun, badge: counts.myDay },
    { to: '/tasks', label: 'All Tasks', icon: ListTodo, badge: counts.all },
    { to: '/upcoming', label: 'Upcoming', icon: CalendarClock, badge: counts.upcoming },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays, badge: 0 },
    { to: '/categories', label: 'Categories', icon: FolderKanban, badge: 0 },
    { to: '/important', label: 'Important', icon: Star, badge: counts.important },
    { to: '/completed', label: 'Completed', icon: CheckCircle2, badge: counts.completed },
    { to: '/analytics', label: 'Analytics', icon: BarChart3, badge: 0 },
    { to: '/settings', label: 'Settings', icon: Settings, badge: 0 },
  ];

  const isDark =
    settings?.theme === 'dark' ||
    (settings?.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const initials = (user?.name ?? 'U')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              TaskFlow
            </span>
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Productivity Suite
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-3 mb-3">
        <button
          type="button"
          onClick={() => {
            setQuickAddOpen(true);
            setMobileMenuOpen(false);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
        >
          <Plus className="h-4 w-4" />
          Quick Add Task
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {item.badge > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
            style={{ backgroundColor: user?.avatarColor ?? '#4F46E5' }}
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {user?.name}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full shadow-2xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/85 px-4 sm:px-6 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Reminders & Overdue Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {totalAlerts}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 z-40 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold">Reminders & Alerts</h3>
                      <span className="text-xs text-slate-400">{totalAlerts} active</span>
                    </div>

                    {totalAlerts === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        You're all caught up! No pending alerts.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto">
                        {dueReminders.map((rem) => (
                          <div
                            key={rem.reminderId}
                            className="flex items-start justify-between gap-2 rounded-xl bg-sky-50 p-2.5 text-xs dark:bg-sky-950/50"
                          >
                            <div>
                              <p className="font-semibold text-sky-900 dark:text-sky-200">
                                {rem.task.title}
                              </p>
                              <p className="text-sky-700 dark:text-sky-400">Reminder due now</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => dismissReminder(rem.reminderId)}
                              title="Mark read"
                              className="rounded-lg p-1 text-sky-700 hover:bg-sky-100 dark:text-sky-300"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}

                        {settings?.overdueDigestEnabled &&
                          counts.overdue.slice(0, 5).map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                navigate('/tasks?filter=overdue');
                              }}
                              className="flex w-full items-start gap-2 rounded-xl bg-rose-50 p-2.5 text-left text-xs hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/60"
                            >
                              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                              <div>
                                <p className="font-semibold text-rose-900 dark:text-rose-200">
                                  {task.title}
                                </p>
                                <p className="text-rose-700 dark:text-rose-400">
                                  Overdue · Due {task.dueDate}
                                </p>
                              </div>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="sm:hidden inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Task
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <TaskModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </div>
  );
};
