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

test.after(async () => {
  await db.end();
});