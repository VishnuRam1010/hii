import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { logActivity } from '../db/sqlite.ts';
import { type AuthenticatedRequest, requireAuth } from '../utils/auth.ts';
import {
  hydrateTasks,
  mapActivity,
  mapCategory,
  mapSettings,
  mapTag,
  mapUser,
} from '../utils/mappers.ts';

export function createOrganizationRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth);

  // Categories
  router.get('/categories', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM categories WHERE user_id = ? ORDER BY is_default DESC, name ASC`)
      .all(req.auth!.userId) as Record<string, unknown>[];
    res.json({ categories: rows.map(mapCategory) });
  });

  router.post('/categories', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const color = typeof req.body?.color === 'string' ? req.body.color : '#6366F1';
    const icon = typeof req.body?.icon === 'string' ? req.body.icon : 'folder';

    if (!name) {
      res.status(400).json({ error: 'Category name is required' });
      return;
    }

    const exists = db
      .prepare(`SELECT id FROM categories WHERE user_id = ? AND LOWER(name) = LOWER(?)`)
      .get(userId, name);
    if (exists) {
      res.status(409).json({ error: 'Category already exists' });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO categories (id, user_id, name, color, icon, is_default, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)`
    ).run(id, userId, name, color, icon, now);

    logActivity(db, userId, 'category_created', `Created category "${name}"`);
    const row = db.prepare(`SELECT * FROM categories WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ category: mapCategory(row) });
  });

  router.patch('/categories/:id', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const id = String(req.params.id);
    const existing = db
      .prepare(`SELECT * FROM categories WHERE id = ? AND user_id = ?`)
      .get(id, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : String(existing.name);
    const color = typeof req.body?.color === 'string' ? req.body.color : String(existing.color);
    const icon = typeof req.body?.icon === 'string' ? req.body.icon : String(existing.icon);

    db.prepare(`UPDATE categories SET name = ?, color = ?, icon = ? WHERE id = ? AND user_id = ?`).run(
      name,
      color,
      icon,
      id,
      userId
    );
    const updated = db.prepare(`SELECT * FROM categories WHERE id = ?`).get(id) as Record<string, unknown>;
    res.json({ category: mapCategory(updated) });
  });

  router.delete('/categories/:id', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const id = String(req.params.id);
    const result = db.prepare(`DELETE FROM categories WHERE id = ? AND user_id = ?`).run(id, userId);
    if (Number(result.changes) === 0) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    res.json({ deleted: true });
  });

  // Tags
  router.get('/tags', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM tags WHERE user_id = ? ORDER BY name ASC`)
      .all(req.auth!.userId) as Record<string, unknown>[];
    res.json({ tags: rows.map(mapTag) });
  });

  router.post('/tags', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const color = typeof req.body?.color === 'string' ? req.body.color : '#0EA5E9';
    if (!name) {
      res.status(400).json({ error: 'Tag name is required' });
      return;
    }

    const existing = db
      .prepare(`SELECT * FROM tags WHERE user_id = ? AND LOWER(name) = LOWER(?)`)
      .get(userId, name) as Record<string, unknown> | undefined;
    if (existing) {
      res.json({ tag: mapTag(existing) });
      return;
    }

    const id = crypto.randomUUID();
    db.prepare(`INSERT INTO tags (id, user_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)`).run(
      id,
      userId,
      name,
      color,
      new Date().toISOString()
    );
    const row = db.prepare(`SELECT * FROM tags WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ tag: mapTag(row) });
  });

  router.delete('/tags/:id', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const result = db.prepare(`DELETE FROM tags WHERE id = ? AND user_id = ?`).run(String(req.params.id), userId);
    if (Number(result.changes) === 0) {
      res.status(404).json({ error: 'Tag not found' });
      return;
    }
    res.json({ deleted: true });
  });

  // Activities
  router.get('/activities', (req: AuthenticatedRequest, res) => {
    const limit = Math.min(Number(req.query.limit ?? 30), 100);
    const rows = db
      .prepare(`SELECT * FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`)
      .all(req.auth!.userId, limit) as Record<string, unknown>[];
    res.json({ activities: rows.map(mapActivity) });
  });

  // Reminders
  router.post('/reminders/:id/trigger', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const reminderId = String(req.params.id);
    db.prepare(
      `UPDATE reminders SET is_triggered = 1
       WHERE id = ? AND task_id IN (SELECT id FROM tasks WHERE user_id = ?)`
    ).run(reminderId, userId);
    res.json({ triggered: true });
  });

  // Profile & Settings
  router.patch('/profile', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : String(existing.name);
    const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim() : String(existing.bio ?? '');
    const avatarColor =
      typeof req.body?.avatarColor === 'string' ? req.body.avatarColor : String(existing.avatar_color ?? '#4F46E5');

    db.prepare(`UPDATE users SET name = ?, bio = ?, avatar_color = ?, updated_at = ? WHERE id = ?`).run(
      name,
      bio,
      avatarColor,
      new Date().toISOString(),
      userId
    );
    logActivity(db, userId, 'profile_updated', 'Updated user profile');
    const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as Record<string, unknown>;
    res.json({ user: mapUser(updated) });
  });

  router.patch('/settings', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const existing = db.prepare(`SELECT * FROM user_settings WHERE user_id = ?`).get(userId) as Record<
      string,
      unknown
    >;
    const current = mapSettings(existing);
    const body = req.body ?? {};

    const next = {
      theme: ['light', 'dark', 'system'].includes(body.theme) ? body.theme : current.theme,
      notificationsEnabled:
        body.notificationsEnabled !== undefined ? Boolean(body.notificationsEnabled) : current.notificationsEnabled,
      browserAlertsEnabled:
        body.browserAlertsEnabled !== undefined ? Boolean(body.browserAlertsEnabled) : current.browserAlertsEnabled,
      overdueDigestEnabled:
        body.overdueDigestEnabled !== undefined ? Boolean(body.overdueDigestEnabled) : current.overdueDigestEnabled,
      defaultPriority: ['low', 'medium', 'high', 'urgent'].includes(body.defaultPriority)
        ? body.defaultPriority
        : current.defaultPriority,
      dateFormat: ['YYYY-MM-DD', 'MM/DD/YYYY', 'DD/MM/YYYY'].includes(body.dateFormat)
        ? body.dateFormat
        : current.dateFormat,
      timeFormat: ['12h', '24h'].includes(body.timeFormat) ? body.timeFormat : current.timeFormat,
      weekStart: ['sunday', 'monday'].includes(body.weekStart) ? body.weekStart : current.weekStart,
    };

    db.prepare(
      `UPDATE user_settings SET
        theme = ?, notifications_enabled = ?, browser_alerts_enabled = ?,
        overdue_digest_enabled = ?, default_priority = ?, date_format = ?,
        time_format = ?, week_start = ?
       WHERE user_id = ?`
    ).run(
      next.theme,
      next.notificationsEnabled ? 1 : 0,
      next.browserAlertsEnabled ? 1 : 0,
      next.overdueDigestEnabled ? 1 : 0,
      next.defaultPriority,
      next.dateFormat,
      next.timeFormat,
      next.weekStart,
      userId
    );

    const updated = db.prepare(`SELECT * FROM user_settings WHERE user_id = ?`).get(userId) as Record<
      string,
      unknown
    >;
    res.json({ settings: mapSettings(updated) });
  });

  router.get('/export', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const taskRows = db.prepare(`SELECT * FROM tasks WHERE user_id = ?`).all(userId) as Record<string, unknown>[];
    const catRows = db.prepare(`SELECT * FROM categories WHERE user_id = ?`).all(userId) as Record<string, unknown>[];
    const tagRows = db.prepare(`SELECT * FROM tags WHERE user_id = ?`).all(userId) as Record<string, unknown>[];

    res.json({
      exportedAt: new Date().toISOString(),
      tasks: hydrateTasks(db, taskRows),
      categories: catRows.map(mapCategory),
      tags: tagRows.map(mapTag),
    });
  });

  router.delete('/account', (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
    res.json({ deleted: true });
  });

  return router;
}
