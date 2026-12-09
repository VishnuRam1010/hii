import type { DatabaseSync } from 'node:sqlite';
import type {
  ActivityLog,
  Category,
  Reminder,
  Subtask,
  Tag,
  Task,
  User,
  UserSettings,
} from '../../src/types/index.ts';

type Row = Record<string, unknown>;

export function mapUser(row: Row): User {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    bio: String(row.bio ?? ''),
    avatarColor: String(row.avatar_color ?? '#4F46E5'),
    createdAt: String(row.created_at),
  };
}

export function mapSettings(row: Row): UserSettings {
  return {
    userId: String(row.user_id),
    theme: (row.theme as UserSettings['theme']) ?? 'system',
    notificationsEnabled: Boolean(row.notifications_enabled),
    browserAlertsEnabled: Boolean(row.browser_alerts_enabled),
    overdueDigestEnabled: Boolean(row.overdue_digest_enabled),
    defaultPriority: (row.default_priority as UserSettings['defaultPriority']) ?? 'medium',
    dateFormat: (row.date_format as UserSettings['dateFormat']) ?? 'YYYY-MM-DD',
    timeFormat: (row.time_format as UserSettings['timeFormat']) ?? '12h',
    weekStart: (row.week_start as UserSettings['weekStart']) ?? 'monday',
  };
}

export function mapCategory(row: Row): Category {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    color: String(row.color),
    icon: String(row.icon),
    isDefault: Boolean(row.is_default),
    createdAt: String(row.created_at),
  };
}

export function mapTag(row: Row): Tag {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    color: String(row.color),
    createdAt: String(row.created_at),
  };
}

export function mapActivity(row: Row): ActivityLog {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    taskId: row.task_id ? String(row.task_id) : null,
    action: String(row.action),
    details: String(row.details ?? ''),
    createdAt: String(row.created_at),
  };
}

export function hydrateTasks(db: DatabaseSync, rows: Row[]): Task[] {
  if (rows.length === 0) return [];

  const taskIds = rows.map((r) => String(r.id));
  const placeholders = taskIds.map(() => '?').join(',');

  const tagRows = db
    .prepare(
      `SELECT tt.task_id, t.* FROM task_tags tt
       JOIN tags t ON t.id = tt.tag_id
       WHERE tt.task_id IN (${placeholders})
       ORDER BY t.name ASC`
    )
    .all(...taskIds) as Row[];

  const subtaskRows = db
    .prepare(
      `SELECT * FROM subtasks WHERE task_id IN (${placeholders}) ORDER BY sort_order ASC`
    )
    .all(...taskIds) as Row[];

  const reminderRows = db
    .prepare(
      `SELECT * FROM reminders WHERE task_id IN (${placeholders}) ORDER BY remind_at ASC`
    )
    .all(...taskIds) as Row[];

  const tagsByTask = new Map<string, Tag[]>();
  for (const tr of tagRows) {
    const tid = String(tr.task_id);
    const list = tagsByTask.get(tid) ?? [];
    list.push(mapTag(tr));
    tagsByTask.set(tid, list);
  }

  const subtasksByTask = new Map<string, Subtask[]>();
  for (const sr of subtaskRows) {
    const tid = String(sr.task_id);
    const list = subtasksByTask.get(tid) ?? [];
    list.push({
      id: String(sr.id),
      taskId: tid,
      title: String(sr.title),
      isCompleted: Boolean(sr.is_completed),
      sortOrder: Number(sr.sort_order ?? 0),
    });
    subtasksByTask.set(tid, list);
  }

  const remindersByTask = new Map<string, Reminder[]>();
  for (const rr of reminderRows) {
    const tid = String(rr.task_id);
    const list = remindersByTask.get(tid) ?? [];
    list.push({
      id: String(rr.id),
      taskId: tid,
      remindAt: String(rr.remind_at),
      isTriggered: Boolean(rr.is_triggered),
      createdAt: String(rr.created_at),
    });
    remindersByTask.set(tid, list);
  }

  return rows.map((row) => {
    const id = String(row.id);
    return {
      id,
      userId: String(row.user_id),
      title: String(row.title),
      description: String(row.description ?? ''),
      dueDate: row.due_date ? String(row.due_date) : null,
      dueTime: row.due_time ? String(row.due_time) : null,
      priority: (row.priority as Task['priority']) ?? 'medium',
      status: (row.status as Task['status']) ?? 'not_started',
      categoryId: row.category_id ? String(row.category_id) : null,
      recurrence: (row.recurrence as Task['recurrence']) ?? 'none',
      isImportant: Boolean(row.is_important),
      isPinned: Boolean(row.is_pinned),
      isArchived: Boolean(row.is_archived),
      isMyDay: Boolean(row.is_my_day),
      sortOrder: Number(row.sort_order ?? 0),
      completedAt: row.completed_at ? String(row.completed_at) : null,
      deletedAt: row.deleted_at ? String(row.deleted_at) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      tags: tagsByTask.get(id) ?? [],
      subtasks: subtasksByTask.get(id) ?? [],
      reminders: remindersByTask.get(id) ?? [],
    };
  });
}

export function getHydratedTask(db: DatabaseSync, taskId: string, userId: string): Task | null {
  const row = db
    .prepare(`SELECT * FROM tasks WHERE id = ? AND user_id = ?`)
    .get(taskId, userId) as Row | undefined;
  if (!row) return null;
  return hydrateTasks(db, [row])[0] ?? null;
}
