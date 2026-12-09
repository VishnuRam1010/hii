import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { dataClient } from '../services/dataClient';
import type { ActivityLog, Category, Tag, Task, TaskInput } from '../types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface TaskContextValue {
  tasks: Task[];
  categories: Category[];
  tags: Tag[];
  activities: ActivityLog[];
  loading: boolean;
  dueReminders: Array<{ reminderId: string; task: Task; remindAt: string }>;
  refreshAll: () => Promise<void>;
  createTask: (input: TaskInput) => Promise<Task>;
  updateTask: (taskId: string, patch: Partial<TaskInput>, opts?: { silent?: boolean }) => Promise<Task>;
  toggleComplete: (task: Task) => Promise<void>;
  duplicateTask: (taskId: string) => Promise<Task>;
  deleteTask: (task: Task, permanent?: boolean) => Promise<void>;
  restoreTask: (taskId: string) => Promise<void>;
  bulkAction: (action: 'complete' | 'delete' | 'restore' | 'archive', taskIds: string[]) => Promise<void>;
  reorderTasks: (orderedIds: string[]) => Promise<void>;
  emptyTrash: () => Promise<void>;
  createCategory: (name: string, color: string, icon: string) => Promise<Category>;
  updateCategory: (id: string, patch: { name?: string; color?: string; icon?: string }) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  createTag: (name: string, color: string) => Promise<Tag>;
  deleteTag: (id: string) => Promise<void>;
  dismissReminder: (reminderId: string) => Promise<void>;
}

const TaskContext = createContext<TaskContextValue | null>(null);

export const TaskProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, settings } = useAuth();
  const { showToast } = useToast();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshAll = useCallback(async () => {
    if (!user) {
      setTasks([]);
      setCategories([]);
      setTags([]);
      setActivities([]);
      return;
    }
    setLoading(true);
    try {
      const [taskList, catList, tagList, actList] = await Promise.all([
        dataClient.listTasks(true),
        dataClient.listCategories(),
        dataClient.listTags(),
        dataClient.listActivities(40),
      ]);
      setTasks(taskList);
      setCategories(catList);
      setTags(tagList);
      setActivities(actList);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to load workspace data',
        description: err instanceof Error ? err.message : 'Please try refreshing.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const refreshActivities = useCallback(async () => {
    if (!user) return;
    try {
      const actList = await dataClient.listActivities(40);
      setActivities(actList);
    } catch {
      // ignore non-critical refresh failure
    }
  }, [user]);

  const createTask = useCallback(
    async (input: TaskInput) => {
      const created = await dataClient.createTask(input);
      setTasks((prev) => [created, ...prev]);
      showToast({ type: 'success', title: 'Task created', description: created.title });
      refreshActivities();
      return created;
    },
    [showToast, refreshActivities]
  );

  const updateTask = useCallback(
    async (taskId: string, patch: Partial<TaskInput>, opts?: { silent?: boolean }) => {
      const { task, spawnedTask } = await dataClient.updateTask(taskId, patch);
      setTasks((prev) => {
        const mapped = prev.map((t) => (t.id === taskId ? task : t));
        return spawnedTask ? [spawnedTask, ...mapped] : mapped;
      });
      if (!opts?.silent) {
        if (spawnedTask) {
          showToast({
            type: 'success',
            title: 'Task completed & next occurrence scheduled',
            description: `Next due: ${spawnedTask.dueDate ?? 'Upcoming'}`,
          });
        } else {
          showToast({ type: 'success', title: 'Task updated' });
        }
      }
      refreshActivities();
      return task;
    },
    [showToast, refreshActivities]
  );

  const toggleComplete = useCallback(
    async (task: Task) => {
      const prevStatus = task.status;
      const nextStatus = prevStatus === 'completed' ? 'not_started' : 'completed';
      const { task: updated, spawnedTask } = await dataClient.updateTask(task.id, { status: nextStatus });
      setTasks((prev) => {
        const mapped = prev.map((t) => (t.id === task.id ? updated : t));
        return spawnedTask ? [spawnedTask, ...mapped] : mapped;
      });
      showToast({
        type: 'success',
        title: nextStatus === 'completed' ? 'Task completed' : 'Task marked active',
        description: spawnedTask
          ? `Recurring task scheduled for ${spawnedTask.dueDate ?? 'next cycle'}`
          : task.title,
        undoLabel: 'Undo',
        onUndo: async () => {
          const { task: reverted } = await dataClient.updateTask(task.id, { status: prevStatus });
          setTasks((prev) => prev.map((t) => (t.id === task.id ? reverted : t)));
          refreshActivities();
        },
      });
      refreshActivities();
    },
    [showToast, refreshActivities]
  );

  const duplicateTask = useCallback(
    async (taskId: string) => {
      const copy = await dataClient.duplicateTask(taskId);
      setTasks((prev) => [copy, ...prev]);
      showToast({ type: 'success', title: 'Task duplicated', description: copy.title });
      refreshActivities();
      return copy;
    },
    [showToast, refreshActivities]
  );

  const deleteTask = useCallback(
    async (task: Task, permanent = false) => {
      await dataClient.deleteTask(task.id, permanent);
      if (permanent) {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        showToast({ type: 'info', title: 'Task permanently deleted' });
      } else {
        const deletedAt = new Date().toISOString();
        setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, deletedAt } : t)));
        showToast({
          type: 'info',
          title: 'Moved to Trash',
          description: task.title,
          undoLabel: 'Restore',
          onUndo: async () => {
            const restored = await dataClient.restoreTask(task.id);
            setTasks((prev) => prev.map((t) => (t.id === task.id ? restored : t)));
            refreshActivities();
          },
        });
      }
      refreshActivities();
    },
    [showToast, refreshActivities]
  );

  const restoreTask = useCallback(
    async (taskId: string) => {
      const restored = await dataClient.restoreTask(taskId);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? restored : t)));
      showToast({ type: 'success', title: 'Task restored', description: restored.title });
      refreshActivities();
    },
    [showToast, refreshActivities]
  );

  const bulkAction = useCallback(
    async (action: 'complete' | 'delete' | 'restore' | 'archive', taskIds: string[]) => {
      await dataClient.bulkAction(action, taskIds);
      const fresh = await dataClient.listTasks(true);
      setTasks(fresh);
      showToast({
        type: 'success',
        title: `Updated ${taskIds.length} task${taskIds.length === 1 ? '' : 's'}`,
      });
      refreshActivities();
    },
    [showToast, refreshActivities]
  );

  const reorderTasks = useCallback(async (orderedIds: string[]) => {
    setTasks((prev) => {
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
      return prev
        .map((t) => (orderMap.has(t.id) ? { ...t, sortOrder: orderMap.get(t.id)! } : t))
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.sortOrder - b.sortOrder);
    });
    await dataClient.reorderTasks(orderedIds);
  }, []);

  const emptyTrash = useCallback(async () => {
    await dataClient.emptyTrash();
    setTasks((prev) => prev.filter((t) => !t.deletedAt));
    showToast({ type: 'info', title: 'Trash emptied' });
    refreshActivities();
  }, [showToast, refreshActivities]);

  const createCategory = useCallback(
    async (name: string, color: string, icon: string) => {
      const cat = await dataClient.createCategory(name, color, icon);
      setCategories((prev) => [...prev, cat]);
      showToast({ type: 'success', title: 'Category created', description: cat.name });
      return cat;
    },
    [showToast]
  );

  const updateCategory = useCallback(
    async (id: string, patch: { name?: string; color?: string; icon?: string }) => {
      const cat = await dataClient.updateCategory(id, patch);
      setCategories((prev) => prev.map((c) => (c.id === id ? cat : c)));
      showToast({ type: 'success', title: 'Category updated' });
      return cat;
    },
    [showToast]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      await dataClient.deleteCategory(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
      setTasks((prev) => prev.map((t) => (t.categoryId === id ? { ...t, categoryId: null } : t)));
      showToast({ type: 'info', title: 'Category deleted' });
    },
    [showToast]
  );

  const createTag = useCallback(async (name: string, color: string) => {
    const tag = await dataClient.createTag(name, color);
    setTags((prev) => (prev.some((t) => t.id === tag.id) ? prev : [...prev, tag]));
    return tag;
  }, []);

  const deleteTag = useCallback(
    async (id: string) => {
      await dataClient.deleteTag(id);
      setTags((prev) => prev.filter((t) => t.id !== id));
      setTasks((prev) => prev.map((t) => ({ ...t, tags: t.tags.filter((tg) => tg.id !== id) })));
      showToast({ type: 'info', title: 'Tag removed' });
    },
    [showToast]
  );

  // Reminder polling & alert engine
  const [dueReminders, setDueReminders] = useState<Array<{ reminderId: string; task: Task; remindAt: string }>>([]);

  useEffect(() => {
    if (!user || !settings?.notificationsEnabled) {
      setDueReminders([]);
      return;
    }

    const checkReminders = () => {
      const nowMs = Date.now();
      const due: Array<{ reminderId: string; task: Task; remindAt: string }> = [];
      for (const task of tasks) {
        if (task.deletedAt || task.status === 'completed') continue;
        for (const rem of task.reminders) {
          if (rem.isTriggered) continue;
          const remMs = new Date(rem.remindAt).getTime();
          if (!Number.isNaN(remMs) && remMs <= nowMs) {
            due.push({ reminderId: rem.id, task, remindAt: rem.remindAt });
          }
        }
      }
      setDueReminders(due);

      if (
        due.length > 0 &&
        settings.browserAlertsEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        const first = due[0];
        const storageKey = `notified_${first.reminderId}`;
        if (!sessionStorage.getItem(storageKey)) {
          sessionStorage.setItem(storageKey, '1');
          new Notification(`TaskFlow Reminder: ${first.task.title}`, {
            body: first.task.description || 'Scheduled task reminder is due now.',
          });
        }
      }
    };

    checkReminders();
    const timer = setInterval(checkReminders, 15000);
    return () => clearInterval(timer);
  }, [tasks, user, settings?.notificationsEnabled, settings?.browserAlertsEnabled]);

  const dismissReminder = useCallback(async (reminderId: string) => {
    await dataClient.triggerReminder(reminderId);
    setTasks((prev) =>
      prev.map((t) => ({
        ...t,
        reminders: t.reminders.map((r) => (r.id === reminderId ? { ...r, isTriggered: true } : r)),
      }))
    );
  }, []);

  return (
    <TaskContext.Provider
      value={{
        tasks,
        categories,
        tags,
        activities,
        loading,
        dueReminders,
        refreshAll,
        createTask,
        updateTask,
        toggleComplete,
        duplicateTask,
        deleteTask,
        restoreTask,
        bulkAction,
        reorderTasks,
        emptyTrash,
        createCategory,
        updateCategory,
        deleteCategory,
        createTag,
        deleteTag,
        dismissReminder,
      }}
    >
      {children}
    </TaskContext.Provider>
  );
};

export function useTasks(): TaskContextValue {
  const ctx = useContext(TaskContext);
  if (!ctx) throw new Error('useTasks must be used within TaskProvider');
  return ctx;
}
