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
const { updateDeviceStatus } = await import(
  "../../dist/device/device.service.js"
);

async function createFixture() {
  const ownerA = randomUUID();
  const ownerB = randomUUID();
  const organizationA = randomUUID();
  const organizationB = randomUUID();
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const deviceId = randomUUID();

  await db.query(
    `INSERT INTO users (id, name, role)
     VALUES ($1, 'Status Test Owner A', 'owner'),
            ($2, 'Status Test Owner B', 'owner')`,
    [ownerA, ownerB],
  );

  await db.query(
    `INSERT INTO organizations (id, name, active)
     VALUES ($1, 'Status Test Organization A', TRUE),
            ($2, 'Status Test Organization B', TRUE)`,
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
     VALUES ($1, 'Status Test Workspace A', 'worker', $2, $3),
            ($4, 'Status Test Workspace B', 'worker', $5, $6)`,
    [workspaceA, ownerA, organizationA, workspaceB, ownerB, organizationB],
  );

  await db.query(
    `INSERT INTO devices (id, name, user_id, workspace_id, status)
     VALUES ($1, 'Status Test Device', $2, $3, 'pending')`,
    [deviceId, ownerA, workspaceA],
  );

  return { ownerA, ownerB, organizationA, organizationB, workspaceA, workspaceB, deviceId };
}

async function cleanupFixture(f) {
  await db.query("DELETE FROM devices WHERE id = $1", [f.deviceId]);
  await db.query(
    "DELETE FROM workspaces WHERE id IN ($1, $2)",
    [f.workspaceA, f.workspaceB],
  );
  await db.query(
    "DELETE FROM organizations WHERE id = ANY($1::uuid[])",
    [[f.organizationA, f.organizationB]],
  );
  await db.query(
    "DELETE FROM users WHERE id = ANY($1::uuid[])",
    [[f.ownerA, f.ownerB]],
  );
}
test("another owner cannot change device status", async () => {
  const f = await createFixture();

  try {
    const result = await updateDeviceStatus(f.deviceId, f.ownerB, "active");
    assert.equal(result, null);

    const stored = await db.query(
      "SELECT status FROM devices WHERE id = $1",
      [f.deviceId],
    );
    assert.equal(stored.rows[0].status, "pending");
  } finally {
    await cleanupFixture(f);
  }
});

test("owner can activate their own device", async () => {
  const f = await createFixture();

  try {
    const result = await updateDeviceStatus(f.deviceId, f.ownerA, "active");
    assert.equal(result?.status, "active");
  } finally {
    await cleanupFixture(f);
  }
});

test("revoked device cannot be reactivated", async () => {
  const f = await createFixture();

  try {
    const revoked = await updateDeviceStatus(f.deviceId, f.ownerA, "revoked");
    assert.equal(revoked?.status, "revoked");

    const reactivated = await updateDeviceStatus(
      f.deviceId,
      f.ownerA,
      "active",
    );
    assert.equal(reactivated, null);

    const stored = await db.query(
      "SELECT status FROM devices WHERE id = $1",
      [f.deviceId],
    );
    assert.equal(stored.rows[0].status, "revoked");
  } finally {
    await cleanupFixture(f);
  }
});

test.after(async () => {
  await db.end();
});