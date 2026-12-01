import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import "dotenv/config";

assert.equal(
  process.env.DB_NAME,
  "momentum_test",
  "Safety check: test must use momentum_test",
);

const { db } = await import("../../dist/db/database.js");
const { registerDevice } = await import("../../dist/device/device.service.js");

test("owner cannot register a device in another organization's workspace", async () => {
  const ownerA = randomUUID();
  const ownerB = randomUUID();
  const organizationA = randomUUID();
  const organizationB = randomUUID();
  const workspaceB = randomUUID();

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Test Owner A', 'owner'),
              ($2, 'Test Owner B', 'owner')`,
      [ownerA, ownerB],
    );

    await db.query(
      `INSERT INTO organizations (id, name, active)
       VALUES ($1, 'Device Registration Org A', TRUE),
              ($2, 'Device Registration Org B', TRUE)`,
      [organizationA, organizationB],
    );

    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, active)
       VALUES ($1, $2, 'admin', TRUE),
              ($3, $4, 'admin', TRUE)`,
      [organizationA, ownerA, organizationB, ownerB],
    );

    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id, organization_id)
       VALUES ($1, 'Workspace B', 'worker', $2, $3)`,
      [workspaceB, ownerB, organizationB],
    );

    await assert.rejects(
      registerDevice("Isolation test device", ownerA, workspaceB),
      /Workspace not found or access denied/,
    );
  } finally {
    await db.query("DELETE FROM devices WHERE user_id = ANY($1::uuid[])", [[ownerA, ownerB]]);
    await db.query("DELETE FROM workspaces WHERE id = $1", [workspaceB]);
    await db.query(
      "DELETE FROM organizations WHERE id = ANY($1::uuid[])",
      [[organizationA, organizationB]],
    );
    await db.query(
      "DELETE FROM users WHERE id = ANY($1::uuid[])",
      [[ownerA, ownerB]],
    );
  }
});

test("owner can register a device in their own organization workspace", async () => {
  const ownerId = randomUUID();
  const organizationId = randomUUID();
  const workspaceId = randomUUID();

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Test Owner', 'owner')`,
      [ownerId],
    );

    await db.query(
      `INSERT INTO organizations (id, name, active)
       VALUES ($1, 'Device Registration Owner Org', TRUE)`,
      [organizationId],
    );

    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, active)
       VALUES ($1, $2, 'admin', TRUE)`,
      [organizationId, ownerId],
    );

    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id, organization_id)
       VALUES ($1, 'Owner Workspace', 'worker', $2, $3)`,
      [workspaceId, ownerId, organizationId],
    );

    const device = await registerDevice(
      "Own workspace test device",
      ownerId,
      workspaceId,
    );

    assert.equal(device.userId, ownerId);
    assert.equal(device.workspaceId, workspaceId);
    assert.equal(device.status, "pending");

    await db.query("DELETE FROM devices WHERE id = $1", [device.id]);
  } finally {
    await db.query("DELETE FROM workspaces WHERE id = $1", [workspaceId]);
    await db.query("DELETE FROM organizations WHERE id = $1", [organizationId]);
    await db.query("DELETE FROM users WHERE id = $1", [ownerId]);
  }
});

test.after(async () => {
  await db.end();
});