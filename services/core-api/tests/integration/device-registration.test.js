import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import "dotenv/config";

test("owner cannot register a device in another owner's workspace", async () => {
  assert.equal(
    process.env.DB_NAME,
    "momentum_test",
    "Safety check: test must use momentum_test",
  );

  const db = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });

  const ownerA = randomUUID();
  const ownerB = randomUUID();
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();

  try {
    await db.query("BEGIN");

    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Test Owner A', 'owner'),
              ($2, 'Test Owner B', 'owner')`,
      [ownerA, ownerB],
    );

    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id)
       VALUES ($1, 'Workspace A', 'worker', $2),
              ($3, 'Workspace B', 'worker', $4)`,
      [workspaceA, ownerA, workspaceB, ownerB],
    );

    const result = await db.query(
      `INSERT INTO devices (name, user_id, workspace_id, status)
       SELECT $1, $2, w.id, 'pending'
       FROM workspaces w
       WHERE w.id = $3
         AND w.owner_id = $2
         AND w.active = TRUE
         AND w.type = 'worker'
       RETURNING id`,
      ["Isolation test device", ownerA, workspaceB],
    );

    assert.equal(result.rowCount, 0);
  } finally {
    await db.query("ROLLBACK").catch(() => {});
    await db.end();
  }
});

test("owner can register a device in their own workspace", async () => {
  assert.equal(
    process.env.DB_NAME,
    "momentum_test",
    "Safety check: test must use momentum_test",
  );

  const db = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });

  const ownerId = randomUUID();
  const workspaceId = randomUUID();

  try {
    await db.query("BEGIN");

    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Test Owner', 'owner')`,
      [ownerId],
    );

    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id)
       VALUES ($1, 'Owner Workspace', 'worker', $2)`,
      [workspaceId, ownerId],
    );

    const result = await db.query(
      `INSERT INTO devices (name, user_id, workspace_id, status)
       SELECT $1, $2, w.id, 'pending'
       FROM workspaces w
       WHERE w.id = $3
         AND w.owner_id = $2
         AND w.active = TRUE
         AND w.type = 'worker'
       RETURNING id, user_id, workspace_id, status`,
      ["Own workspace test device", ownerId, workspaceId],
    );

    assert.equal(result.rowCount, 1);
    assert.equal(result.rows[0].user_id, ownerId);
    assert.equal(result.rows[0].workspace_id, workspaceId);
    assert.equal(result.rows[0].status, "pending");
  } finally {
    await db.query("ROLLBACK").catch(() => {});
    await db.end();
  }
});
