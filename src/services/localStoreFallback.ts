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
import { computeNextRecurringDate } from '../utils/taskUtils';

const STORAGE_KEY = 'taskflow_local_db_v1';

interface StoredUser extends User {
  passwordHash: string;
}

interface LocalDbState {
  users: StoredUser[];
  settings: UserSettings[];
  categories: Category[];
  tags: Tag[];
  tasks: Task[];
  activities: ActivityLog[];
  passwordResets: Array<{ email: string; code: string; expiresAt: number }>;
}

const DEFAULT_CATEGORY_SEEDS = [
  { name: 'Personal', color: '#6366F1', icon: 'user' },
  { name: 'Education', color: '#8B5CF6', icon: 'graduation-cap' },
  { name: 'Work', color: '#2563EB', icon: 'briefcase' },
  { name: 'Projects', color: '#0EA5E9', icon: 'rocket' },
  { name: 'Shopping', color: '#10B981', icon: 'shopping-bag' },
  { name: 'Health', color: '#F43F5E', icon: 'heart-pulse' },
];

function uuid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function hashText(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return text;
}

function readDb(): LocalDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as LocalDbState;
  } catch {
    // ignore corrupted storage
  }
  return {
    users: [],
    settings: [],
    categories: [],
    tags: [],
    tasks: [],
    activities: [],
    passwordResets: [],
  };
}

function writeDb(state: LocalDbState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function makeDefaultSettings(userId: string): UserSettings {
  return {
    userId,
    theme: 'system',
    notificationsEnabled: true,
    browserAlertsEnabled: false,
    overdueDigestEnabled: true,
    defaultPriority: 'medium',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    weekStart: 'monday',
  };
}

function ensureUserSeeds(db: LocalDbState, userId: string): UserSettings {
  let settings = db.settings.find((s) => s.userId === userId);
  if (!settings) {
    settings = makeDefaultSettings(userId);
    db.settings.push(settings);
  }
  const hasCats = db.categories.some((c) => c.userId === userId);
  if (!hasCats) {
    const now = new Date().toISOString();
    for (const seed of DEFAULT_CATEGORY_SEEDS) {
      db.categories.push({
        id: uuid(),
        userId,
        name: seed.name,
        color: seed.color,
        icon: seed.icon,
        isDefault: true,
        createdAt: now,
      });
    }
  }
  return settings;
}

function appendActivity(db: LocalDbState, userId: string, action: string, details: string, taskId: string | null = null) {
  db.activities.unshift({
    id: uuid(),
    userId,
    taskId,
    action,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.activities.length > 300) {
    db.activities = db.activities.slice(0, 300);
  }
}

function toPublicUser(u: StoredUser): User {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    bio: u.bio,
    avatarColor: u.avatarColor,
    createdAt: u.createdAt,
  };
}

export const localStore = {
  async register(name: string, email: string, password: string): Promise<AuthSession> {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) throw new Error('Name must be at least 2 characters');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('Please enter a valid email address');
    if (password.length < 6) throw new Error('Password must be at least 6 characters');

    const db = readDb();
    if (db.users.some((u) => u.email === cleanEmail)) {
      throw new Error('An account with this email already exists');
    }

    const now = new Date().toISOString();
    const user: StoredUser = {
      id: uuid(),
      name: cleanName,
      email: cleanEmail,
      passwordHash: await hashText(password),
      bio: '',
      avatarColor: '#4F46E5',
      createdAt: now,
    };
    db.users.push(user);
    const settings = ensureUserSeeds(db, user.id);
    appendActivity(db, user.id, 'account_created', 'Welcome to TaskFlow! Account registered.');
    writeDb(db);

    return {
      token: `local:${user.id}`,
      user: toPublicUser(user),
      settings,
    };
  },

  async login(email: string, password: string): Promise<AuthSession> {
    const cleanEmail = email.trim().toLowerCase();
    const db = readDb();
    const user = db.users.find((u) => u.email === cleanEmail);
    const hashed = await hashText(password);
    if (!user || user.passwordHash !== hashed) {
      throw new Error('Invalid email or password');
    }
    const settings = ensureUserSeeds(db, user.id);
    writeDb(db);
    return { token: `local:${user.id}`, user: toPublicUser(user), settings };
  },

  async getMe(token: string): Promise<{ user: User; settings: UserSettings }> {
    const userId = token.replace(/^local:/, '');
    const db = readDb();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('Session expired');
    const settings = ensureUserSeeds(db, user.id);
    writeDb(db);
    return { user: toPublicUser(user), settings };
  },

  async forgotPassword(email: string): Promise<{ message: string; resetCode?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const db = readDb();
    const user = db.users.find((u) => u.email === cleanEmail);
    if (!user) return { message: 'If an account matches that email, a reset code has been generated.' };
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    db.passwordResets.push({ email: cleanEmail, code, expiresAt: Date.now() + 15 * 60 * 1000 });
    writeDb(db);
    return { message: 'Verification code generated (valid for 15 minutes).', resetCode: code };
  },

  async resetPassword(email: string, code: string, newPassword: string): Promise<{ message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim().toUpperCase();
    if (newPassword.length < 6) throw new Error('Password must be at least 6 characters');
    const db = readDb();
    const entry = db.passwordResets.find(
      (r) => r.email === cleanEmail && r.code === cleanCode && r.expiresAt > Date.now()
    );
    const user = db.users.find((u) => u.email === cleanEmail);
    if (!entry || !user) throw new Error('Reset code is invalid or expired');
    user.passwordHash = await hashText(newPassword);
    db.passwordResets = db.passwordResets.filter((r) => r !== entry);
    appendActivity(db, user.id, 'password_reset', 'Password was reset successfully.');
    writeDb(db);
    return { message: 'Password updated successfully. You can now sign in.' };
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    if (newPassword.length < 6) throw new Error('Password must be at least 6 characters');
    const db = readDb();
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.passwordHash !== (await hashText(currentPassword))) {
      throw new Error('Current password is incorrect');
    }
    user.passwordHash = await hashText(newPassword);
    appendActivity(db, userId, 'password_changed', 'Account password changed.');
    writeDb(db);
  },

  listTasks(userId: string, includeDeleted = false): Task[] {
    const db = readDb();
    return db.tasks
      .filter((t) => t.userId === userId && (includeDeleted || !t.deletedAt))
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.sortOrder - b.sortOrder);
  },

  createTask(userId: string, input: TaskInput): Task {
    const db = readDb();
    const title = input.title.trim();
    if (!title) throw new Error('Task title is required');
    const now = new Date().toISOString();
    const userTags = db.tags.filter((t) => t.userId === userId);
    const maxOrder = db.tasks
      .filter((t) => t.userId === userId)
      .reduce((acc, t) => Math.max(acc, t.sortOrder), -1);
    const id = uuid();
    const status = input.status ?? 'not_started';

    const task: Task = {
      id,
      userId,
      title,
      description: (input.description ?? '').trim(),
      dueDate: input.dueDate ?? null,
      dueTime: input.dueTime ?? null,
      priority: input.priority ?? 'medium',
      status,
      categoryId: input.categoryId ?? null,
      recurrence: input.recurrence ?? 'none',
      isImportant: Boolean(input.isImportant),
      isPinned: Boolean(input.isPinned),
      isArchived: Boolean(input.isArchived),
      isMyDay: Boolean(input.isMyDay),
      sortOrder: maxOrder + 1,
      completedAt: status === 'completed' ? now : null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      tags: userTags.filter((t) => (input.tagIds ?? []).includes(t.id)),
      subtasks: (input.subtasks ?? [])
        .filter((s) => s.title.trim())
        .map((s, idx) => ({
          id: s.id ?? uuid(),
          taskId: id,
          title: s.title.trim(),
          isCompleted: Boolean(s.isCompleted),
          sortOrder: idx,
        })),
      reminders: input.reminderAt
        ? [{ id: uuid(), taskId: id, remindAt: input.reminderAt, isTriggered: false, createdAt: now }]
        : [],
    };
    db.tasks.push(task);
    appendActivity(db, userId, 'task_created', `Created task "${title}"`, id);
    writeDb(db);
    return task;
  },

  updateTask(userId: string, taskId: string, patch: Partial<TaskInput>): { task: Task; spawnedTask: Task | null } {
    const db = readDb();
    const idx = db.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
    if (idx === -1) throw new Error('Task not found');
    const existing = db.tasks[idx];
    const now = new Date().toISOString();
    const nextTitle = patch.title !== undefined ? patch.title.trim() : existing.title;
    if (!nextTitle) throw new Error('Task title cannot be empty');

    const nextStatus = patch.status ?? existing.status;
    let completedAt = existing.completedAt;
    if (nextStatus === 'completed' && existing.status !== 'completed') completedAt = now;
    else if (nextStatus !== 'completed') completedAt = null;

    const userTags = db.tags.filter((t) => t.userId === userId);

    const updated: Task = {
      ...existing,
      title: nextTitle,
      description: patch.description !== undefined ? patch.description.trim() : existing.description,
      dueDate: patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
      dueTime: patch.dueTime !== undefined ? patch.dueTime : existing.dueTime,
      priority: patch.priority ?? existing.priority,
      status: nextStatus,
      categoryId: patch.categoryId !== undefined ? patch.categoryId : existing.categoryId,
      recurrence: patch.recurrence ?? existing.recurrence,
      isImportant: patch.isImportant !== undefined ? patch.isImportant : existing.isImportant,
      isPinned: patch.isPinned !== undefined ? patch.isPinned : existing.isPinned,
      isArchived: patch.isArchived !== undefined ? patch.isArchived : existing.isArchived,
      isMyDay: patch.isMyDay !== undefined ? patch.isMyDay : existing.isMyDay,
      completedAt,
      updatedAt: now,
      tags: patch.tagIds !== undefined ? userTags.filter((t) => patch.tagIds!.includes(t.id)) : existing.tags,
      subtasks:
        patch.subtasks !== undefined
          ? patch.subtasks
              .filter((s) => s.title.trim())
              .map((s, i) => ({
                id: s.id ?? uuid(),
                taskId,
                title: s.title.trim(),
                isCompleted: Boolean(s.isCompleted),
                sortOrder: i,
              }))
          : existing.subtasks,
      reminders:
        patch.reminderAt !== undefined
          ? patch.reminderAt
            ? [{ id: uuid(), taskId, remindAt: patch.reminderAt, isTriggered: false, createdAt: now }]
            : []
          : existing.reminders,
    };

    db.tasks[idx] = updated;
    let spawnedTask: Task | null = null;

    if (nextStatus === 'completed' && existing.status !== 'completed') {
      appendActivity(db, userId, 'task_completed', `Completed task "${nextTitle}"`, taskId);
      if (updated.recurrence !== 'none') {
        const nextId = uuid();
        spawnedTask = {
          ...updated,
          id: nextId,
          status: 'not_started',
          dueDate: computeNextRecurringDate(updated.dueDate, updated.recurrence),
          isPinned: false,
          isArchived: false,
          completedAt: null,
          createdAt: now,
          updatedAt: now,
          subtasks: updated.subtasks.map((s) => ({ ...s, id: uuid(), taskId: nextId, isCompleted: false })),
          reminders: [],
        };
        db.tasks.push(spawnedTask);
        appendActivity(
          db,
          userId,
          'task_recurred',
          `Scheduled next ${updated.recurrence} occurrence for "${nextTitle}"`,
          nextId
        );
      }
    } else {
      appendActivity(db, userId, 'task_updated', `Updated task "${nextTitle}"`, taskId);
    }

    writeDb(db);
    return { task: updated, spawnedTask };
  },

  duplicateTask(userId: string, taskId: string): Task {
    const db = readDb();
    const existing = db.tasks.find((t) => t.id === taskId && t.userId === userId);
    if (!existing) throw new Error('Task not found');
    const now = new Date().toISOString();
    const newId = uuid();
    const copy: Task = {
      ...existing,
      id: newId,
      title: `${existing.title} (Copy)`,
      status: 'not_started',
      isPinned: false,
      isArchived: false,
      completedAt: null,
      deletedAt: null,
      sortOrder: existing.sortOrder + 1,
      createdAt: now,
      updatedAt: now,
      subtasks: existing.subtasks.map((s) => ({ ...s, id: uuid(), taskId: newId, isCompleted: false })),
      reminders: [],
    };
    db.tasks.push(copy);
    appendActivity(db, userId, 'task_duplicated', `Duplicated task "${existing.title}"`, newId);
    writeDb(db);
    return copy;
  },

  deleteTask(userId: string, taskId: string, permanent = false): void {
    const db = readDb();
    const existing = db.tasks.find((t) => t.id === taskId && t.userId === userId);
    if (!existing) return;
    if (permanent) {
      db.tasks = db.tasks.filter((t) => !(t.id === taskId && t.userId === userId));
      appendActivity(db, userId, 'task_deleted_permanent', `Permanently deleted "${existing.title}"`);
    } else {
      existing.deletedAt = new Date().toISOString();
      existing.updatedAt = existing.deletedAt;
      appendActivity(db, userId, 'task_deleted', `Moved "${existing.title}" to Trash`, taskId);
    }
    writeDb(db);
  },

  restoreTask(userId: string, taskId: string): Task {
    const db = readDb();
    const existing = db.tasks.find((t) => t.id === taskId && t.userId === userId);
    if (!existing) throw new Error('Task not found');
    existing.deletedAt = null;
    existing.updatedAt = new Date().toISOString();
    appendActivity(db, userId, 'task_restored', `Restored task "${existing.title}"`, taskId);
    writeDb(db);
    return existing;
  },

  bulkAction(userId: string, action: 'complete' | 'delete' | 'restore' | 'archive', taskIds: string[]): void {
    const db = readDb();
    const now = new Date().toISOString();
    for (const t of db.tasks) {
      if (t.userId !== userId || !taskIds.includes(t.id)) continue;
      if (action === 'complete') {
        t.status = 'completed';
        t.completedAt = now;
      } else if (action === 'delete') {
        t.deletedAt = now;
      } else if (action === 'restore') {
        t.deletedAt = null;
      } else if (action === 'archive') {
        t.isArchived = true;
      }
      t.updatedAt = now;
    }
    appendActivity(db, userId, `bulk_${action}`, `Applied ${action} to ${taskIds.length} tasks`);
    writeDb(db);
  },

  reorderTasks(userId: string, orderedIds: string[]): void {
    const db = readDb();
    orderedIds.forEach((id, idx) => {
      const t = db.tasks.find((item) => item.id === id && item.userId === userId);
      if (t) t.sortOrder = idx;
    });
    writeDb(db);
  },

  emptyTrash(userId: string): void {
    const db = readDb();
    db.tasks = db.tasks.filter((t) => !(t.userId === userId && t.deletedAt !== null));
    appendActivity(db, userId, 'trash_emptied', 'Emptied Trash');
    writeDb(db);
  },

  listCategories(userId: string): Category[] {
    const db = readDb();
    ensureUserSeeds(db, userId);
    writeDb(db);
    return db.categories.filter((c) => c.userId === userId);
  },

  createCategory(userId: string, name: string, color: string, icon: string): Category {
    const db = readDb();
    const clean = name.trim();
    if (!clean) throw new Error('Category name is required');
    if (db.categories.some((c) => c.userId === userId && c.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('Category already exists');
    }
    const cat: Category = {
      id: uuid(),
      userId,
      name: clean,
      color,
      icon,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    db.categories.push(cat);
    appendActivity(db, userId, 'category_created', `Created category "${clean}"`);
    writeDb(db);
    return cat;
  },

  updateCategory(userId: string, id: string, patch: { name?: string; color?: string; icon?: string }): Category {
    const db = readDb();
    const cat = db.categories.find((c) => c.id === id && c.userId === userId);
    if (!cat) throw new Error('Category not found');
    if (patch.name?.trim()) cat.name = patch.name.trim();
    if (patch.color) cat.color = patch.color;
    if (patch.icon) cat.icon = patch.icon;
    writeDb(db);
    return cat;
  },

  deleteCategory(userId: string, id: string): void {
    const db = readDb();
    db.categories = db.categories.filter((c) => !(c.id === id && c.userId === userId));
    db.tasks.forEach((t) => {
      if (t.userId === userId && t.categoryId === id) t.categoryId = null;
    });
    writeDb(db);
  },

  listTags(userId: string): Tag[] {
    const db = readDb();
    return db.tags.filter((t) => t.userId === userId);
  },

  createTag(userId: string, name: string, color: string): Tag {
    const db = readDb();
    const clean = name.trim();
    if (!clean) throw new Error('Tag name is required');
    const existing = db.tags.find((t) => t.userId === userId && t.name.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    const tag: Tag = { id: uuid(), userId, name: clean, color, createdAt: new Date().toISOString() };
    db.tags.push(tag);
    writeDb(db);
    return tag;
  },

  deleteTag(userId: string, id: string): void {
    const db = readDb();
    db.tags = db.tags.filter((t) => !(t.id === id && t.userId === userId));
    db.tasks.forEach((task) => {
      if (task.userId === userId) task.tags = task.tags.filter((t) => t.id !== id);
    });
    writeDb(db);
  },

  listActivities(userId: string, limit = 30): ActivityLog[] {
    const db = readDb();
    return db.activities.filter((a) => a.userId === userId).slice(0, limit);
  },

  triggerReminder(userId: string, reminderId: string): void {
    const db = readDb();
    for (const task of db.tasks) {
      if (task.userId !== userId) continue;
      for (const rem of task.reminders) {
        if (rem.id === reminderId) rem.isTriggered = true;
      }
    }
    writeDb(db);
  },

  updateProfile(userId: string, patch: { name?: string; bio?: string; avatarColor?: string }): User {
    const db = readDb();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('User not found');
    if (patch.name?.trim()) user.name = patch.name.trim();
    if (patch.bio !== undefined) user.bio = patch.bio.trim();
    if (patch.avatarColor) user.avatarColor = patch.avatarColor;
    appendActivity(db, userId, 'profile_updated', 'Updated user profile');
    writeDb(db);
    return toPublicUser(user);
  },

  updateSettings(userId: string, patch: Partial<UserSettings>): UserSettings {
    const db = readDb();
    const current = ensureUserSeeds(db, userId);
    Object.assign(current, patch);
    writeDb(db);
    return { ...current };
  },

  exportData(userId: string) {
    const db = readDb();
    return {
      exportedAt: new Date().toISOString(),
      tasks: db.tasks.filter((t) => t.userId === userId),
      categories: db.categories.filter((c) => c.userId === userId),
      tags: db.tags.filter((t) => t.userId === userId),
    };
  },

  deleteAccount(userId: string): void {
    const db = readDb();
    db.users = db.users.filter((u) => u.id !== userId);
    db.settings = db.settings.filter((s) => s.userId !== userId);
    db.categories = db.categories.filter((c) => c.userId !== userId);
    db.tags = db.tags.filter((t) => t.userId !== userId);
    db.tasks = db.tasks.filter((t) => t.userId !== userId);
    db.activities = db.activities.filter((a) => a.userId !== userId);
    writeDb(db);
  },
};
