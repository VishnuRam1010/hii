import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { logActivity, seedUserDefaults } from '../db/sqlite.ts';
import {
  type AuthenticatedRequest,
  hashPassword,
  requireAuth,
  signToken,
  verifyPassword,
} from '../utils/auth.ts';
import { mapSettings, mapUser } from '../utils/mappers.ts';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  router.post('/register', (req, res) => {
    const { name, email, password } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPassword = typeof password === 'string' ? password : '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters' });
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }
    if (cleanPassword.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(cleanPassword);

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, bio, avatar_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, '', '#4F46E5', ?, ?)`
    ).run(userId, cleanName, cleanEmail, passwordHash, now, now);

    seedUserDefaults(db, userId);
    logActivity(db, userId, 'account_created', 'Welcome to TaskFlow! Account registered.');

    const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as Record<string, unknown>;
    const settingsRow = db
      .prepare(`SELECT * FROM user_settings WHERE user_id = ?`)
      .get(userId) as Record<string, unknown>;

    const token = signToken({ userId, email: cleanEmail });
    res.status(201).json({
      token,
      user: mapUser(userRow),
      settings: mapSettings(settingsRow),
    });
  });

  router.post('/login', (req, res) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPassword = typeof password === 'string' ? password : '';

    if (!cleanEmail || !cleanPassword) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const userRow = db.prepare(`SELECT * FROM users WHERE email = ?`).get(cleanEmail) as
      | Record<string, unknown>
      | undefined;
    if (!userRow || !verifyPassword(cleanPassword, String(userRow.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const userId = String(userRow.id);
    seedUserDefaults(db, userId);
    const settingsRow = db
      .prepare(`SELECT * FROM user_settings WHERE user_id = ?`)
      .get(userId) as Record<string, unknown>;

    const token = signToken({ userId, email: cleanEmail });
    res.json({
      token,
      user: mapUser(userRow),
      settings: mapSettings(settingsRow),
    });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as
      | Record<string, unknown>
      | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    seedUserDefaults(db, userId);
    const settingsRow = db
      .prepare(`SELECT * FROM user_settings WHERE user_id = ?`)
      .get(userId) as Record<string, unknown>;

    res.json({
      user: mapUser(userRow),
      settings: mapSettings(settingsRow),
    });
  });

  router.post('/forgot-password', (req, res) => {
    const { email } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!isValidEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }

    const userRow = db.prepare(`SELECT id FROM users WHERE email = ?`).get(cleanEmail) as
      | { id: string }
      | undefined;

    if (!userRow) {
      res.json({
        message: 'If an account matches that email, a reset code has been generated.',
      });
      return;
    }

    const rawCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

    db.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), userRow.id, tokenHash, expiresAt, now.toISOString());

    res.json({
      message: 'Verification code generated (valid for 15 minutes).',
      resetCode: rawCode,
    });
  });

  router.post('/reset-password', (req, res) => {
    const { email, code, newPassword } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    const cleanPassword = typeof newPassword === 'string' ? newPassword : '';

    if (!isValidEmail(cleanEmail) || !cleanCode || cleanPassword.length < 6) {
      res.status(400).json({ error: 'Valid email, reset code, and password (min 6 chars) are required' });
      return;
    }

    const userRow = db.prepare(`SELECT id FROM users WHERE email = ?`).get(cleanEmail) as
      | { id: string }
      | undefined;
    if (!userRow) {
      res.status(400).json({ error: 'Invalid email or reset code' });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(cleanCode).digest('hex');
    const resetRow = db
      .prepare(
        `SELECT id, expires_at, used_at FROM password_resets
         WHERE user_id = ? AND token_hash = ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(userRow.id, tokenHash) as { id: string; expires_at: string; used_at: string | null } | undefined;

    if (!resetRow || resetRow.used_at || new Date(resetRow.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Reset code is invalid or expired' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      hashPassword(cleanPassword),
      now,
      userRow.id
    );
    db.prepare(`UPDATE password_resets SET used_at = ? WHERE id = ?`).run(now, resetRow.id);
    logActivity(db, userRow.id, 'password_reset', 'Password was reset successfully.');

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  });

  router.post('/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.auth!.userId;
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'Current password and new password (min 6 chars) are required' });
      return;
    }

    const userRow = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(userId) as
      | { password_hash: string }
      | undefined;
    if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect' });
      return;
    }

    db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      hashPassword(newPassword),
      new Date().toISOString(),
      userId
    );
    logActivity(db, userId, 'password_changed', 'Account password changed.');
    res.json({ message: 'Password changed successfully' });
  });

  return router;
}
