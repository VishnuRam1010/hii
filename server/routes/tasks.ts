import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { logActivity } from '../db/sqlite.ts';
import { type AuthenticatedRequest, requireAuth } from '../utils/auth.ts';
import { getHydratedTask, hydrateTasks } from '../utils/mappers.ts';
import type { Priority, Recurrence, TaskStatus } from '../../src/types/index.ts';

const VALID_PRIORITIES = new Set<Priority>(['low', 'medium', 'high', 'urgent']);
const VALID_STATUSES = new Set<TaskStatus>(['not_started', 'in_progress', 'completed', 'on_hold']);
const VALID_RECURRENCES = new Set<Recurrence>(['none', 'daily', 'weekly', 'monthly']);

function computeNextDueDate(currentDue: string | null, recurrence: Recurrence): string | null {
  if (recurrence === 'none') return null;
  const base = currentDue ? new Date(`${currentDue}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return null;
  if (recurrence === 'daily') {
    base.setUTCDate(base.getUTCDate() + 1);
  } else if (recurrence === 'weekly') {
    base.setUTCDate(base.getUTCDate() + 7);
  } else if (recurrence === 'monthly') {
    base.setUTCMonth(base.getUTCMonth() + 1);
  }
  return base.toISOString().slice(0, 10);
}

function syncSubtasks(
  db: DatabaseSync,
  taskId: string,
  subtasks: Array<{ id?: string; title: string; isCompleted?: boolean }>
): void {
  db.prepare(`DELETE FROM subtasks WHERE task_id = ?`).run(taskId);
  const insert = db.prepare(
    `INSERT INTO subtasks (id, task_id, title, is_completed, sort_order) VALUES (?, ?, ?, ?, ?)`
  );
  subtasks.forEach((item, index) => {
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) return;
    insert.run(
      item.id && typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      taskId,
      title,
      item.isCompleted ? 1 : 0,
      index
    );
  });
}

function syncTaskTags(db: DatabaseSync, userId: string, taskId: string, tagIds: string[]): void {
  db.prepare(`DELETE FROM task_tags WHERE task_id = ?`).run(taskId);
  if (tagIds.length === 0) return;

  const verifyTag = db.prepare(`SELECT id FROM tags WHERE id = ? AND user_id = ?`);
  const insert = db.prepare(`INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)`);
  for (const tagId of tagIds) {
    if (verifyTag.get(tagId, userId)) {
      insert.run(taskId, tagId);
    }
  }
}

function syncReminder(db: DatabaseSync, taskId: string, reminderAt: string | null | undefined): void {
  if (reminderAt === undefined) return;
  db.prepare(`DELETE FROM reminders WHERE task_id = ?`).run(taskId);
  if (reminderAt && reminderAt.trim()) {
    db.prepare(
      `INSERT INTO reminders (id, task_id, remind_at, is_triggered, created_at) VALUES (?, ?, ?, 0, ?)`
    ).run(crypto.randomUUID(), taskId, reminderAt.trim(), new Date().toISOString());
  }
}

export function createTasksRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const includeDeleted = req.query.includeDeleted === 'true';
    const sql = includeDeleted
      ? `SELECT * FROM tasks WHERE user_id = ? ORDER BY is_pinned DESC, sort_order ASC, created_at DESC`
      : `SELECT * FROM tasks WHERE user_id = ? AND deleted_at IS NULL ORDER BY is_pinned DESC, sort_order ASC, created_at DESC`;

    const rows = db.prepare(sql).all(userId) as Record<string, unknown>[];
    res.json({ tasks: hydrateTasks(db, rows) });
  });

  router.post('/', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Task title is required' });
      return;
    }

    const priority: Priority = VALID_PRIORITIES.has(body.priority) ? body.priority : 'medium';
    const status: TaskStatus = VALID_STATUSES.has(body.status) ? body.status : 'not_started';
    const recurrence: Recurrence = VALID_RECURRENCES.has(body.recurrence) ? body.recurrence : 'none';
    const categoryId =
      typeof body.categoryId === 'string' && body.categoryId
        ? ((db.prepare(`SELECT id FROM categories WHERE id = ? AND user_id = ?`).get(body.categoryId, userId) as
            | { id: string }
            | undefined)?.id ?? null)
        : null;

    const maxOrderRow = db
      .prepare(`SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM tasks WHERE user_id = ?`)
      .get(userId) as { max_order: number };

    const taskId = crypto.randomUUID();
    const now = new Date().toISOString();
    const completedAt = status === 'completed' ? now : null;

    db.prepare(
      `INSERT INTO tasks (
        id, user_id, title, description, due_date, due_time, priority, status,
        category_id, recurrence, is_important, is_pinned, is_archived, is_my_day,
        sort_order, completed_at, deleted_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    ).run(
      taskId,
      userId,
      title,
      typeof body.description === 'string' ? body.description.trim() : '',
      typeof body.dueDate === 'string' && body.dueDate ? body.dueDate : null,
      typeof body.dueTime === 'string' && body.dueTime ? body.dueTime : null,
      priority,
      status,
      categoryId,
      recurrence,
      body.isImportant ? 1 : 0,
      body.isPinned ? 1 : 0,
      body.isArchived ? 1 : 0,
      body.isMyDay ? 1 : 0,
      (maxOrderRow?.max_order ?? -1) + 1,
      completedAt,
      now,
      now
    );

    if (Array.isArray(body.tagIds)) {
      syncTaskTags(db, userId, taskId, body.tagIds.filter((x: unknown): x is string => typeof x === 'string'));
    }
    if (Array.isArray(body.subtasks)) {
      syncSubtasks(db, taskId, body.subtasks);
    }
    if (typeof body.reminderAt === 'string' && body.reminderAt.trim()) {
      syncReminder(db, taskId, body.reminderAt);
    }

    logActivity(db, userId, 'task_created', `Created task "${title}"`, taskId);
    const task = getHydratedTask(db, taskId, userId);
    res.status(201).json({ task });
  });

  router.patch('/:id', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const taskId = String(req.params.id);
    const existing = getHydratedTask(db, taskId, userId);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const body = req.body ?? {};
    const title = body.title !== undefined ? String(body.title).trim() : existing.title;
    if (!title) {
      res.status(400).json({ error: 'Task title cannot be empty' });
      return;
    }

    const nextStatus: TaskStatus = VALID_STATUSES.has(body.status) ? body.status : existing.status;
    const nextPriority: Priority = VALID_PRIORITIES.has(body.priority) ? body.priority : existing.priority;
    const nextRecurrence: Recurrence = VALID_RECURRENCES.has(body.recurrence)
      ? body.recurrence
      : existing.recurrence;

    let nextCategoryId = existing.categoryId;
    if (body.categoryId !== undefined) {
      if (!body.categoryId) {
        nextCategoryId = null;
      } else {
        const cat = db
          .prepare(`SELECT id FROM categories WHERE id = ? AND user_id = ?`)
          .get(String(body.categoryId), userId) as { id: string } | undefined;
        nextCategoryId = cat ? cat.id : null;
      }
    }

    const now = new Date().toISOString();
    let completedAt = existing.completedAt;
    if (nextStatus === 'completed' && existing.status !== 'completed') {
      completedAt = now;
    } else if (nextStatus !== 'completed') {
      completedAt = null;
    }

    db.prepare(
      `UPDATE tasks SET
        title = ?, description = ?, due_date = ?, due_time = ?, priority = ?, status = ?,
        category_id = ?, recurrence = ?, is_important = ?, is_pinned = ?, is_archived = ?,
        is_my_day = ?, completed_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      title,
      body.description !== undefined ? String(body.description).trim() : existing.description,
      body.dueDate !== undefined ? (body.dueDate ? String(body.dueDate) : null) : existing.dueDate,
      body.dueTime !== undefined ? (body.dueTime ? String(body.dueTime) : null) : existing.dueTime,
      nextPriority,
      nextStatus,
      nextCategoryId,
      nextRecurrence,
      body.isImportant !== undefined ? (body.isImportant ? 1 : 0) : existing.isImportant ? 1 : 0,
      body.isPinned !== undefined ? (body.isPinned ? 1 : 0) : existing.isPinned ? 1 : 0,
      body.isArchived !== undefined ? (body.isArchived ? 1 : 0) : existing.isArchived ? 1 : 0,
      body.isMyDay !== undefined ? (body.isMyDay ? 1 : 0) : existing.isMyDay ? 1 : 0,
      completedAt,
      now,
      taskId,
      userId
    );

    if (Array.isArray(body.tagIds)) {
      syncTaskTags(db, userId, taskId, body.tagIds.filter((x: unknown): x is string => typeof x === 'string'));
    }
    if (Array.isArray(body.subtasks)) {
      syncSubtasks(db, taskId, body.subtasks);
    }
    if (body.reminderAt !== undefined) {
      syncReminder(db, taskId, body.reminderAt);
    }

    let spawnedTask = null;
    if (nextStatus === 'completed' && existing.status !== 'completed') {
      logActivity(db, userId, 'task_completed', `Completed task "${title}"`, taskId);

      if (nextRecurrence !== 'none') {
        const nextDue = computeNextDueDate(
          body.dueDate !== undefined ? body.dueDate : existing.dueDate,
          nextRecurrence
        );
        const newId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO tasks (
            id, user_id, title, description, due_date, due_time, priority, status,
            category_id, recurrence, is_important, is_pinned, is_archived, is_my_day,
            sort_order, completed_at, deleted_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'not_started', ?, ?, ?, 0, 0, ?, ?, NULL, NULL, ?, ?)`
        ).run(
          newId,
          userId,
          title,
          body.description !== undefined ? String(body.description).trim() : existing.description,
          nextDue,
          body.dueTime !== undefined ? body.dueTime : existing.dueTime,
          nextPriority,
          nextCategoryId,
          nextRecurrence,
          existing.isImportant ? 1 : 0,
          0,
          existing.sortOrder,
          now,
          now
        );

        const updatedAfter = getHydratedTask(db, taskId, userId)!;
        if (updatedAfter.tags.length > 0) {
          syncTaskTags(db, userId, newId, updatedAfter.tags.map((t) => t.id));
        }
        if (updatedAfter.subtasks.length > 0) {
          syncSubtasks(
            db,
            newId,
            updatedAfter.subtasks.map((s) => ({ title: s.title, isCompleted: false }))
          );
        }
        spawnedTask = getHydratedTask(db, newId, userId);
        logActivity(db, userId, 'task_recurred', `Scheduled next ${nextRecurrence} occurrence for "${title}"`, newId);
      }
    } else {
      logActivity(db, userId, 'task_updated', `Updated task "${title}"`, taskId);
    }

    const updated = getHydratedTask(db, taskId, userId);
    res.json({ task: updated, spawnedTask });
  });

  router.post('/:id/duplicate', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const existing = getHydratedTask(db, String(req.params.id), userId);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const newId = crypto.randomUUID();
    const now = new Date().toISOString();
    const copyTitle = `${existing.title} (Copy)`;
    db.prepare(
      `INSERT INTO tasks (
        id, user_id, title, description, due_date, due_time, priority, status,
        category_id, recurrence, is_important, is_pinned, is_archived, is_my_day,
        sort_order, completed_at, deleted_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'not_started', ?, ?, ?, 0, 0, ?, ?, NULL, NULL, ?, ?)`
    ).run(
      newId,
      userId,
      copyTitle,
      existing.description,
      existing.dueDate,
      existing.dueTime,
      existing.priority,
      existing.categoryId,
      existing.recurrence,
      existing.isImportant ? 1 : 0,
      existing.isMyDay ? 1 : 0,
      existing.sortOrder + 1,
      now,
      now
    );

    if (existing.tags.length > 0) {
      syncTaskTags(db, userId, newId, existing.tags.map((t) => t.id));
    }
    if (existing.subtasks.length > 0) {
      syncSubtasks(
        db,
        newId,
        existing.subtasks.map((s) => ({ title: s.title, isCompleted: false }))
      );
    }

    logActivity(db, userId, 'task_duplicated', `Duplicated task "${existing.title}"`, newId);
    res.status(201).json({ task: getHydratedTask(db, newId, userId) });
  });

  router.delete('/:id', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const taskId = String(req.params.id);
    const permanent = req.query.permanent === 'true';
    const existing = getHydratedTask(db, taskId, userId);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (permanent) {
      db.prepare(`DELETE FROM tasks WHERE id = ? AND user_id = ?`).run(taskId, userId);
      logActivity(db, userId, 'task_deleted_permanent', `Permanently deleted "${existing.title}"`);
    } else {
      const now = new Date().toISOString();
      db.prepare(`UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`).run(
        now,
        now,
        taskId,
        userId
      );
      logActivity(db, userId, 'task_deleted', `Moved "${existing.title}" to Trash`, taskId);
    }
    res.json({ deleted: true, permanent });
  });

  router.post('/:id/restore', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const taskId = String(req.params.id);
    const existing = getHydratedTask(db, taskId, userId);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    db.prepare(`UPDATE tasks SET deleted_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?`).run(
      new Date().toISOString(),
      taskId,
      userId
    );
    logActivity(db, userId, 'task_restored', `Restored task "${existing.title}"`, taskId);
    res.json({ task: getHydratedTask(db, taskId, userId) });
  });

  router.post('/bulk', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const { action, taskIds } = req.body ?? {};
    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      res.status(400).json({ error: 'Select at least one task' });
      return;
    }
    const cleanIds = taskIds.filter((id: unknown): id is string => typeof id === 'string');
    const now = new Date().toISOString();

    if (action === 'complete') {
      const stmt = db.prepare(
        `UPDATE tasks SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`
      );
      for (const id of cleanIds) stmt.run(now, now, id, userId);
      logActivity(db, userId, 'bulk_completed', `Completed ${cleanIds.length} tasks`);
    } else if (action === 'delete') {
      const stmt = db.prepare(`UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`);
      for (const id of cleanIds) stmt.run(now, now, id, userId);
      logActivity(db, userId, 'bulk_deleted', `Moved ${cleanIds.length} tasks to Trash`);
    } else if (action === 'restore') {
      const stmt = db.prepare(`UPDATE tasks SET deleted_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?`);
      for (const id of cleanIds) stmt.run(now, id, userId);
      logActivity(db, userId, 'bulk_restored', `Restored ${cleanIds.length} tasks`);
    } else if (action === 'archive') {
      const stmt = db.prepare(`UPDATE tasks SET is_archived = 1, updated_at = ? WHERE id = ? AND user_id = ?`);
      for (const id of cleanIds) stmt.run(now, id, userId);
      logActivity(db, userId, 'bulk_archived', `Archived ${cleanIds.length} tasks`);
    } else {
      res.status(400).json({ error: 'Unsupported bulk action' });
      return;
    }

    res.json({ updatedCount: cleanIds.length });
  });

  router.post('/reorder', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const { orderedIds } = req.body ?? {};
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ error: 'orderedIds array is required' });
      return;
    }
    const stmt = db.prepare(`UPDATE tasks SET sort_order = ? WHERE id = ? AND user_id = ?`);
    orderedIds.forEach((id: unknown, idx: number) => {
      if (typeof id === 'string') {
        stmt.run(idx, id, userId);
      }
    });
    res.json({ reordered: true });
  });

  router.delete('/trash/empty', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const result = db.prepare(`DELETE FROM tasks WHERE user_id = ? AND deleted_at IS NOT NULL`).run(userId);
    logActivity(db, userId, 'trash_emptied', 'Emptied Trash');
    res.json({ deletedCount: Number(result.changes) });
  });

  return router;
}
