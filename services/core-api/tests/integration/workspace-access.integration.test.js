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
const { createSession, deleteSession } = await import(
  "../../dist/auth/auth.service.js"
);

const API_URL = process.env.API_URL ?? "http://127.0.0.1:3001";

test("workspace access respects user roles and ownership", async () => {
  const adminId = randomUUID();
  const operatorId = randomUUID();
  const otherUserId = randomUUID();

  let adminToken;
  let operatorToken;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES
         ($1, 'Workspace Access Admin', 'admin'),
         ($2, 'Workspace Access Operator', 'operator'),
         ($3, 'Workspace Access Other User', 'owner')`,
      [adminId, operatorId, otherUserId],
    );

    adminToken = await createSession(adminId, "admin");
    operatorToken = await createSession(operatorId, "operator");

    const operatorResponse = await fetch(`${API_URL}/api/v1/workspaces`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${operatorToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Operator Workspace Test",
        type: "worker",
        ownerId: operatorId,
      }),
    });

    assert.equal(
      operatorResponse.status,
      403,
      "Operator must not create a workspace",
    );

    const foreignWorkspaceResponse = await fetch(
      `${API_URL}/api/v1/workspaces`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Foreign Workspace Test",
          type: "worker",
          ownerId: otherUserId,
        }),
      },
    );

    assert.equal(
      foreignWorkspaceResponse.status,
      403,
      "Admin must not create a workspace for another user",
    );

    const ownWorkspaceResponse = await fetch(
      `${API_URL}/api/v1/workspaces`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Admin Workspace Test",
          type: "worker",
          ownerId: adminId,
        }),
      },
    );

    assert.equal(
      ownWorkspaceResponse.status,
      201,
      "Admin must be able to create their own workspace",
    );

    const createdWorkspace = await ownWorkspaceResponse.json();

    assert.equal(createdWorkspace.ownerId, adminId);
    assert.equal(createdWorkspace.name, "Admin Workspace Test");
    assert.equal(createdWorkspace.type, "worker");
  } finally {
    if (adminToken) {
      await deleteSession(adminToken);
    }

    if (operatorToken) {
      await deleteSession(operatorToken);
    }

    await db.query(
      "DELETE FROM workspaces WHERE owner_id = ANY($1::uuid[])",
      [[adminId, operatorId, otherUserId]],
    );

    await db.query(
      "DELETE FROM users WHERE id = ANY($1::uuid[])",
      [[adminId, operatorId, otherUserId]],
    );
  }
});

test("users cannot read or delete another user's workspace", async () => {
  const ownerId = randomUUID();
  const otherUserId = randomUUID();
  const workspaceId = randomUUID();

  let ownerToken;
  let otherUserToken;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES
         ($1, 'Workspace Isolation Owner', 'owner'),
         ($2, 'Workspace Isolation Other User', 'owner')`,
      [ownerId, otherUserId],
    );

    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id, active)
       VALUES ($1, 'Private Workspace Test', 'worker', $2, TRUE)`,
      [workspaceId, ownerId],
    );

    ownerToken = await createSession(ownerId, "owner");
    otherUserToken = await createSession(otherUserId, "owner");

    const headers = {
      Authorization: `Bearer ${otherUserToken}`,
    };

    const readResponse = await fetch(
      `${API_URL}/api/v1/workspaces/${workspaceId}`,
      { headers },
    );

    assert.equal(readResponse.status, 404);

    const listResponse = await fetch(
      `${API_URL}/api/v1/workspaces`,
      { headers },
    );

    assert.equal(listResponse.status, 200);

    const workspaces = await listResponse.json();

    assert.equal(
      workspaces.some((workspace) => workspace.id === workspaceId),
      false,
    );

    const deleteResponse = await fetch(
      `${API_URL}/api/v1/workspaces/${workspaceId}`,
      {
        method: "DELETE",
        headers,
      },
    );

    assert.equal(deleteResponse.status, 404);

    const ownerReadResponse = await fetch(
      `${API_URL}/api/v1/workspaces/${workspaceId}`,
      {
        headers: {
          Authorization: `Bearer ${ownerToken}`,
        },
      },
    );

    assert.equal(ownerReadResponse.status, 200);
  } finally {
    if (ownerToken) {
      await deleteSession(ownerToken);
    }

    if (otherUserToken) {
      await deleteSession(otherUserToken);
    }

    await db.query(
      "DELETE FROM workspaces WHERE id = $1",
      [workspaceId],
    );

    await db.query(
      "DELETE FROM users WHERE id = ANY($1::uuid[])",
      [[ownerId, otherUserId]],
    );
  }
});

test("owner can delete their workspace and its devices are removed", async () => {
  const ownerId = randomUUID();
  const workspaceId = randomUUID();
  const deviceId = randomUUID();

  let ownerToken;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Workspace Delete Test Owner', 'owner')`,
      [ownerId],
    );

    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id, active)
       VALUES ($1, 'Workspace Delete Test', 'worker', $2, TRUE)`,
      [workspaceId, ownerId],
    );

    await db.query(
      `INSERT INTO devices (id, name, user_id, workspace_id, status)
       VALUES ($1, 'Workspace Delete Test Device', $2, $3, 'pending')`,
      [deviceId, ownerId, workspaceId],
    );

    ownerToken = await createSession(ownerId, "owner");

    const response = await fetch(
      `${API_URL}/api/v1/workspaces/${workspaceId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
        },
      },
    );

    assert.equal(
      response.status,
      200,
      "Owner should be able to delete their own workspace",
    );

    assert.deepEqual(await response.json(), { success: true });

    const workspaceResult = await db.query(
      "SELECT id FROM workspaces WHERE id = $1",
      [workspaceId],
    );

    assert.equal(
      workspaceResult.rowCount,
      0,
      "Workspace should be deleted",
    );

    const deviceResult = await db.query(
      "SELECT id FROM devices WHERE id = $1",
      [deviceId],
    );

    assert.equal(
      deviceResult.rowCount,
      0,
      "Devices belonging to the deleted workspace should be removed",
    );
  } finally {
    if (ownerToken) {
      await deleteSession(ownerToken);
    }

    await db.query(
      "DELETE FROM devices WHERE id = $1",
      [deviceId],
    );

    await db.query(
      "DELETE FROM workspaces WHERE id = $1",
      [workspaceId],
    );

    await db.query(
      "DELETE FROM users WHERE id = $1",
      [ownerId],
    );
  }
});

test.after(async () => {
  await db.end();
});
