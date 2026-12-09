import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createApp } from '../app.ts';
import { createDatabase } from '../db/sqlite.ts';

async function startTestServer() {
  const db = createDatabase(':memory:');
  const app = createApp(db);
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

test('TaskFlow API fullstack flow: auth, isolation, CRUD, subtasks, tags, recurring, trash, settings', async () => {
  const srv = await startTestServer();
  try {
    // 1. Health check
    const health = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const healthBody = (await health.json()) as { ok: boolean };
    assert.equal(healthBody.ok, true);

    // 2. Register user A
    const regA = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice Dev', email: 'alice@example.com', password: 'password123' }),
    });
    assert.equal(regA.status, 201);
    const sessionA = (await regA.json()) as { token: string; user: { id: string } };
    assert.ok(sessionA.token);

    // 3. Register user B (to test isolation)
    const regB = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob Ops', email: 'bob@example.com', password: 'password123' }),
    });
    assert.equal(regB.status, 201);
    const sessionB = (await regB.json()) as { token: string };

    const authA = { Authorization: `Bearer ${sessionA.token}`, 'Content-Type': 'application/json' };
    const authB = { Authorization: `Bearer ${sessionB.token}`, 'Content-Type': 'application/json' };

    // 4. Default categories seeded
    const catRes = await fetch(`${srv.baseUrl}/api/categories`, { headers: authA });
    const catData = (await catRes.json()) as { categories: Array<{ id: string; name: string }> };
    assert.equal(catData.categories.length, 6);
    const workCat = catData.categories.find((c) => c.name === 'Work');
    assert.ok(workCat);

    // 5. Create custom category & tag
    const customCatRes = await fetch(`${srv.baseUrl}/api/categories`, {
      method: 'POST',
      headers: authA,
      body: JSON.stringify({ name: 'Side Project', color: '#8B5CF6', icon: 'rocket' }),
    });
    assert.equal(customCatRes.status, 201);

    const tagRes = await fetch(`${srv.baseUrl}/api/tags`, {
      method: 'POST',
      headers: authA,
      body: JSON.stringify({ name: 'sprint', color: '#0EA5E9' }),
    });
    assert.equal(tagRes.status, 201);
    const { tag } = (await tagRes.json()) as { tag: { id: string } };

    // 6. Create recurring task with subtasks & reminder
    const createRes = await fetch(`${srv.baseUrl}/api/tasks`, {
      method: 'POST',
      headers: authA,
      body: JSON.stringify({
        title: 'Weekly Review',
        description: 'Check metrics and plan next week',
        dueDate: '2026-12-10',
        dueTime: '10:00',
        priority: 'high',
        categoryId: workCat.id,
        recurrence: 'weekly',
        isImportant: true,
        isPinned: true,
        tagIds: [tag.id],
        subtasks: [{ title: 'Review KPIs' }, { title: 'Clear inbox' }],
        reminderAt: '2026-12-10T09:30',
      }),
    });
    assert.equal(createRes.status, 201);
    const { task } = (await createRes.json()) as {
      task: { id: string; subtasks: Array<{ id: string }>; tags: Array<{ id: string }>; reminders: Array<{ id: string }> };
    };
    assert.equal(task.subtasks.length, 2);
    assert.equal(task.tags.length, 1);
    assert.equal(task.reminders.length, 1);

    // 7. User B cannot access User A's task
    const bList = await fetch(`${srv.baseUrl}/api/tasks`, { headers: authB });
    const bTasks = (await bList.json()) as { tasks: unknown[] };
    assert.equal(bTasks.tasks.length, 0);

    const bPatch = await fetch(`${srv.baseUrl}/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: authB,
      body: JSON.stringify({ title: 'Hacked' }),
    });
    assert.equal(bPatch.status, 404);

    // 8. Complete recurring task -> spawns next week's occurrence
    const compRes = await fetch(`${srv.baseUrl}/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: authA,
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(compRes.status, 200);
    const compBody = (await compRes.json()) as {
      task: { status: string };
      spawnedTask: { dueDate: string; status: string } | null;
    };
    assert.equal(compBody.task.status, 'completed');
    assert.ok(compBody.spawnedTask);
    assert.equal(compBody.spawnedTask.dueDate, '2026-12-17');
    assert.equal(compBody.spawnedTask.status, 'not_started');

    // 9. Duplicate, soft delete, restore
    const dupRes = await fetch(`${srv.baseUrl}/api/tasks/${task.id}/duplicate`, {
      method: 'POST',
      headers: authA,
    });
    assert.equal(dupRes.status, 201);
    const { task: dupTask } = (await dupRes.json()) as { task: { id: string; title: string } };
    assert.match(dupTask.title, /\(Copy\)$/);

    const delRes = await fetch(`${srv.baseUrl}/api/tasks/${dupTask.id}`, {
      method: 'DELETE',
      headers: authA,
    });
    assert.equal(delRes.status, 200);

    const restRes = await fetch(`${srv.baseUrl}/api/tasks/${dupTask.id}/restore`, {
      method: 'POST',
      headers: authA,
    });
    assert.equal(restRes.status, 200);
    const restored = (await restRes.json()) as { task: { deletedAt: string | null } };
    assert.equal(restored.task.deletedAt, null);

    // 10. Password reset flow
    const forgotRes = await fetch(`${srv.baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com' }),
    });
    const forgotBody = (await forgotRes.json()) as { resetCode: string };
    assert.ok(forgotBody.resetCode);

    const resetRes = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'alice@example.com',
        code: forgotBody.resetCode,
        newPassword: 'newpassword123',
      }),
    });
    assert.equal(resetRes.status, 200);

    const loginNew = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'newpassword123' }),
    });
    assert.equal(loginNew.status, 200);
  } finally {
    await srv.close();
  }
});
