import type {
  ActivityLog,
  AuthSession,
  Category,
  Tag,
  Task,
  TaskInput,
  User,
  UserSettings,
} from '../types';
import { localStore } from './localStoreFallback';

const TOKEN_STORAGE_KEY = 'taskflow_session_token';

export type BackendMode = 'api' | 'local';

let detectedMode: BackendMode | null = null;

async function detectBackend(): Promise<BackendMode> {
  if (detectedMode) return detectedMode;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch('/api/health', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json && json.ok === true) {
        detectedMode = 'api';
        return 'api';
      }
    }
  } catch {
    // static host or API server offline
  }
  detectedMode = 'local';
  return 'local';
}

export function getSavedToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function saveToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getActiveBackendMode(): BackendMode {
  return detectedMode ?? 'api';
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getSavedToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Unexpected response from server (${res.status})`);
  }

  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

function getLocalUserId(): string {
  const token = getSavedToken();
  if (!token) throw new Error('Authentication required');
  return token.replace(/^local:/, '');
}

export const dataClient = {
  async initMode(): Promise<BackendMode> {
    const token = getSavedToken();
    if (token?.startsWith('local:')) {
      detectedMode = 'local';
      return 'local';
    }
    return detectBackend();
  },

  async register(name: string, email: string, password: string): Promise<AuthSession> {
    const mode = await detectBackend();
    if (mode === 'local') {
      const session = await localStore.register(name, email, password);
      saveToken(session.token);
      return session;
    }
    const session = await apiFetch<AuthSession>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    saveToken(session.token);
    return session;
  },

  async login(email: string, password: string): Promise<AuthSession> {
    const mode = await detectBackend();
    if (mode === 'local') {
      const session = await localStore.login(email, password);
      saveToken(session.token);
      return session;
    }
    const session = await apiFetch<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    saveToken(session.token);
    return session;
  },

  async getMe(): Promise<{ user: User; settings: UserSettings }> {
    const token = getSavedToken();
    if (!token) throw new Error('Not authenticated');
    if (token.startsWith('local:') || (await detectBackend()) === 'local') {
      detectedMode = 'local';
      return localStore.getMe(token);
    }
    return apiFetch<{ user: User; settings: UserSettings }>('/api/auth/me');
  },

  async forgotPassword(email: string): Promise<{ message: string; resetCode?: string }> {
    if ((await detectBackend()) === 'local') {
      return localStore.forgotPassword(email);
    }
    return apiFetch('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPassword(email: string, code: string, newPassword: string): Promise<{ message: string }> {
    if ((await detectBackend()) === 'local') {
      return localStore.resetPassword(email, code, newPassword);
    }
    return apiFetch('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    });
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      return localStore.changePassword(getLocalUserId(), currentPassword, newPassword);
    }
    await apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async listTasks(includeDeleted = true): Promise<Task[]> {
    if (getActiveBackendMode() === 'local') {
      return localStore.listTasks(getLocalUserId(), includeDeleted);
    }
    const data = await apiFetch<{ tasks: Task[] }>(`/api/tasks?includeDeleted=${includeDeleted}`);
    return data.tasks;
  },

  async createTask(input: TaskInput): Promise<Task> {
    if (getActiveBackendMode() === 'local') {
      return localStore.createTask(getLocalUserId(), input);
    }
    const data = await apiFetch<{ task: Task }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.task;
  },

  async updateTask(taskId: string, patch: Partial<TaskInput>): Promise<{ task: Task; spawnedTask: Task | null }> {
    if (getActiveBackendMode() === 'local') {
      return localStore.updateTask(getLocalUserId(), taskId, patch);
    }
    return apiFetch<{ task: Task; spawnedTask: Task | null }>(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async duplicateTask(taskId: string): Promise<Task> {
    if (getActiveBackendMode() === 'local') {
      return localStore.duplicateTask(getLocalUserId(), taskId);
    }
    const data = await apiFetch<{ task: Task }>(`/api/tasks/${taskId}/duplicate`, {
      method: 'POST',
    });
    return data.task;
  },

  async deleteTask(taskId: string, permanent = false): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.deleteTask(getLocalUserId(), taskId, permanent);
      return;
    }
    await apiFetch(`/api/tasks/${taskId}?permanent=${permanent}`, { method: 'DELETE' });
  },

  async restoreTask(taskId: string): Promise<Task> {
    if (getActiveBackendMode() === 'local') {
      return localStore.restoreTask(getLocalUserId(), taskId);
    }
    const data = await apiFetch<{ task: Task }>(`/api/tasks/${taskId}/restore`, { method: 'POST' });
    return data.task;
  },

  async bulkAction(action: 'complete' | 'delete' | 'restore' | 'archive', taskIds: string[]): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.bulkAction(getLocalUserId(), action, taskIds);
      return;
    }
    await apiFetch('/api/tasks/bulk', {
      method: 'POST',
      body: JSON.stringify({ action, taskIds }),
    });
  },

  async reorderTasks(orderedIds: string[]): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.reorderTasks(getLocalUserId(), orderedIds);
      return;
    }
    await apiFetch('/api/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    });
  },

  async emptyTrash(): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.emptyTrash(getLocalUserId());
      return;
    }
    await apiFetch('/api/tasks/trash/empty', { method: 'DELETE' });
  },

  async listCategories(): Promise<Category[]> {
    if (getActiveBackendMode() === 'local') {
      return localStore.listCategories(getLocalUserId());
    }
    const data = await apiFetch<{ categories: Category[] }>('/api/categories');
    return data.categories;
  },

  async createCategory(name: string, color: string, icon: string): Promise<Category> {
    if (getActiveBackendMode() === 'local') {
      return localStore.createCategory(getLocalUserId(), name, color, icon);
    }
    const data = await apiFetch<{ category: Category }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name, color, icon }),
    });
    return data.category;
  },

  async updateCategory(id: string, patch: { name?: string; color?: string; icon?: string }): Promise<Category> {
    if (getActiveBackendMode() === 'local') {
      return localStore.updateCategory(getLocalUserId(), id, patch);
    }
    const data = await apiFetch<{ category: Category }>(`/api/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return data.category;
  },

  async deleteCategory(id: string): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.deleteCategory(getLocalUserId(), id);
      return;
    }
    await apiFetch(`/api/categories/${id}`, { method: 'DELETE' });
  },

  async listTags(): Promise<Tag[]> {
    if (getActiveBackendMode() === 'local') {
      return localStore.listTags(getLocalUserId());
    }
    const data = await apiFetch<{ tags: Tag[] }>('/api/tags');
    return data.tags;
  },

  async createTag(name: string, color: string): Promise<Tag> {
    if (getActiveBackendMode() === 'local') {
      return localStore.createTag(getLocalUserId(), name, color);
    }
    const data = await apiFetch<{ tag: Tag }>('/api/tags', {
      method: 'POST',
      body: JSON.stringify({ name, color }),
    });
    return data.tag;
  },

  async deleteTag(id: string): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.deleteTag(getLocalUserId(), id);
      return;
    }
    await apiFetch(`/api/tags/${id}`, { method: 'DELETE' });
  },

  async listActivities(limit = 30): Promise<ActivityLog[]> {
    if (getActiveBackendMode() === 'local') {
      return localStore.listActivities(getLocalUserId(), limit);
    }
    const data = await apiFetch<{ activities: ActivityLog[] }>(`/api/activities?limit=${limit}`);
    return data.activities;
  },

  async triggerReminder(reminderId: string): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.triggerReminder(getLocalUserId(), reminderId);
      return;
    }
    await apiFetch(`/api/reminders/${reminderId}/trigger`, { method: 'POST' });
  },

  async updateProfile(patch: { name?: string; bio?: string; avatarColor?: string }): Promise<User> {
    if (getActiveBackendMode() === 'local') {
      return localStore.updateProfile(getLocalUserId(), patch);
    }
    const data = await apiFetch<{ user: User }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return data.user;
  },

  async updateSettings(patch: Partial<UserSettings>): Promise<UserSettings> {
    if (getActiveBackendMode() === 'local') {
      return localStore.updateSettings(getLocalUserId(), patch);
    }
    const data = await apiFetch<{ settings: UserSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return data.settings;
  },

  async exportData(): Promise<{ exportedAt: string; tasks: Task[]; categories: Category[]; tags: Tag[] }> {
    if (getActiveBackendMode() === 'local') {
      return localStore.exportData(getLocalUserId());
    }
    return apiFetch('/api/export');
  },

  async deleteAccount(): Promise<void> {
    if (getActiveBackendMode() === 'local') {
      localStore.deleteAccount(getLocalUserId());
      saveToken(null);
      return;
    }
    await apiFetch('/api/account', { method: 'DELETE' });
    saveToken(null);
  },
};
