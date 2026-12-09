import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Database,
  Download,
  Lock,
  Palette,
  Save,
  ShieldAlert,
  Sliders,
  User as UserIcon,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dataClient } from '../services/dataClient';
import type {
  DateFormatOption,
  Priority,
  ThemeMode,
  TimeFormatOption,
  WeekStartOption,
} from '../types';

const AVATAR_COLORS = ['#4F46E5', '#2563EB', '#0EA5E9', '#10B981', '#8B5CF6', '#F43F5E'];

export const SettingsPage: React.FC = () => {
  const { user, settings, backendMode, updateProfile, updateSettings, deleteAccount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor ?? '#4F46E5');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingProfile(true);
    try {
      await updateProfile({ name: name.trim(), bio, avatarColor });
      showToast({ type: 'success', title: 'Profile updated' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to update profile',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await dataClient.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      showToast({ type: 'success', title: 'Password updated successfully' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Password change failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleToggleBrowserAlerts = async (checked: boolean) => {
    if (checked && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        showToast({
          type: 'info',
          title: 'Browser notification permission not granted',
        });
      }
    }
    await updateSettings({ browserAlertsEnabled: checked });
    showToast({ type: 'success', title: 'Notification preferences saved' });
  };

  const handleExportJSON = async () => {
    const payload = await dataClient.exportData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskflow-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast({ type: 'success', title: 'Exported JSON backup' });
  };

  const handleExportCSV = async () => {
    const payload = await dataClient.exportData();
    const headers = ['Title', 'Status', 'Priority', 'Due Date', 'Due Time', 'Recurrence', 'Created At'];
    const rows = payload.tasks.map((t) => [
      `"${t.title.replace(/"/g, '""')}"`,
      t.status,
      t.priority,
      t.dueDate ?? '',
      t.dueTime ?? '',
      t.recurrence,
      t.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskflow-tasks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast({ type: 'success', title: 'Exported CSV spreadsheet' });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings & Preferences</h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Customize your workspace, theme, notifications, and data exports.
        </p>
      </div>

      {/* Profile Management */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <UserIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold">Profile Management</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
            <input
              type="email"
              disabled
              value={user?.email ?? ''}
              className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/50"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Bio / Role</label>
          <input
            type="text"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Product designer, student, team lead..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-2">Avatar Accent Color</label>
          <div className="flex items-center gap-2">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAvatarColor(c)}
                className={`h-7 w-7 rounded-full transition ${
                  avatarColor === c ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-slate-900' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" /> {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      {/* Appearance & Productivity Preferences */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <Palette className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold">Theme & Workspace Preferences</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Theme Mode</label>
            <select
              value={settings?.theme ?? 'system'}
              onChange={(e) => updateSettings({ theme: e.target.value as ThemeMode })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
              <option value="system">Match System</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Default Task Priority</label>
            <select
              value={settings?.defaultPriority ?? 'medium'}
              onChange={(e) => updateSettings({ defaultPriority: e.target.value as Priority })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Date Format</label>
            <select
              value={settings?.dateFormat ?? 'YYYY-MM-DD'}
              onChange={(e) => updateSettings({ dateFormat: e.target.value as DateFormatOption })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-09)</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY (12/09/2026)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY (09/12/2026)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Time Format</label>
            <select
              value={settings?.timeFormat ?? '12h'}
              onChange={(e) => updateSettings({ timeFormat: e.target.value as TimeFormatOption })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="12h">12-hour (2:30 PM)</option>
              <option value="24h">24-hour (14:30)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Week Starting Day</label>
            <select
              value={settings?.weekStart ?? 'monday'}
              onChange={(e) => updateSettings({ weekStart: e.target.value as WeekStartOption })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
            </select>
          </div>
        </div>
      </div>

      {/* Notification Preferences */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold">Notification Preferences</h2>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium">In-App Task Reminders</p>
            <p className="text-xs text-slate-500">Alert you inside TaskFlow when scheduled reminders become due.</p>
          </div>
          <input
            type="checkbox"
            checked={settings?.notificationsEnabled ?? true}
            onChange={(e) => updateSettings({ notificationsEnabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium">Browser Push Notifications</p>
            <p className="text-xs text-slate-500">Show native desktop notifications when TaskFlow is open.</p>
          </div>
          <input
            type="checkbox"
            checked={settings?.browserAlertsEnabled ?? false}
            onChange={(e) => handleToggleBrowserAlerts(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium">Overdue Digest Badge</p>
            <p className="text-xs text-slate-500">Include overdue tasks in the notification bell badge.</p>
          </div>
          <input
            type="checkbox"
            checked={settings?.overdueDigestEnabled ?? true}
            onChange={(e) => updateSettings({ overdueDigestEnabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
        </label>
      </div>

      {/* Password & Security */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <Lock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold">Security & Password</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">New Password (min 6 chars)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
          >
            {savingPassword ? 'Updating...' : 'Change Password'}
          </button>
        </div>
      </form>

      {/* Data Export & Account */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold">Data Export & Account</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Database className="h-3 w-3" />
            {backendMode === 'api' ? 'Express + SQLite API' : 'Browser Persistent Storage'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON Backup
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV Spreadsheet
          </button>
        </div>

        <div className="border-t border-slate-100 pt-4 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">Delete Account</p>
              <p className="text-xs text-slate-500">
                Permanently remove your account and all associated tasks, categories, and analytics.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfirmDeleteAccount(true)}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 shrink-0"
          >
            Delete Account
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmDeleteAccount}
        title="Delete Your Account Permanently?"
        message="All your tasks, categories, tags, and activity logs will be permanently deleted."
        confirmLabel="Delete Forever"
        onCancel={() => setConfirmDeleteAccount(false)}
        onConfirm={async () => {
          await deleteAccount();
          setConfirmDeleteAccount(false);
          navigate('/login');
        }}
      />
    </div>
  );
};
