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
  const organizationId = randomUUID();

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

    await db.query(
      `INSERT INTO organizations (id, name, active)
       VALUES ($1, 'Workspace Access Test Org', TRUE)`,
      [organizationId],
    );

    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, active)
       VALUES
         ($1, $2, 'admin', TRUE),
         ($1, $3, 'operator', TRUE)`,
      [organizationId, adminId, operatorId],
    );
    adminToken = await createSession(adminId, "admin");
    operatorToken = await createSession(operatorId, "operator");

    const operatorResponse = await fetch(API_URL + "/api/v1/organizations/" + organizationId + "/workspaces", {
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
      API_URL + "/api/v1/organizations/" + organizationId + "/workspaces",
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
      API_URL + "/api/v1/organizations/" + organizationId + "/workspaces",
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
      "DELETE FROM organizations WHERE id = $1",
      [organizationId],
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
  const organizationId = randomUUID();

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
      `INSERT INTO organizations (id, name, active)
       VALUES ($1, 'Workspace Isolation Test Org', TRUE)`,
      [organizationId],
    );

    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, active)
       VALUES
         ($1, $2, 'admin', TRUE),
         ($1, $3, 'operator', TRUE)`,
      [organizationId, ownerId, otherUserId],
    );
    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id, organization_id, active)
       VALUES ($1, 'Private Workspace Test', 'worker', $2, $3, TRUE)`,
      [workspaceId, ownerId, organizationId],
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
      "DELETE FROM organizations WHERE id = $1",
      [organizationId],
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
  const organizationId = randomUUID();

  let ownerToken;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Workspace Delete Test Owner', 'owner')`,
      [ownerId],
    );

    await db.query(
      `INSERT INTO organizations (id, name, active)
       VALUES ($1, 'Workspace Delete Test Org', TRUE)`,
      [organizationId],
    );

    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, active)
       VALUES ($1, $2, 'admin', TRUE)`,
      [organizationId, ownerId],
    );
    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id, organization_id, active)
       VALUES ($1, 'Workspace Delete Test', 'worker', $2, $3, TRUE)`,
      [workspaceId, ownerId, organizationId],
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
      "DELETE FROM organizations WHERE id = $1",
      [organizationId],
    );
    await db.query(
      "DELETE FROM users WHERE id = $1",
      [ownerId],
    );
  }
});
test("only the Platform Owner can create organizations", async () => {
  const adminId = randomUUID();
  const operatorId = randomUUID();

  let adminToken;
  let operatorToken;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES
         ($1, 'Organization Access Admin', 'admin'),
         ($2, 'Organization Access Operator', 'operator')`,
      [adminId, operatorId],
    );

    adminToken = await createSession(adminId, "admin");
    operatorToken = await createSession(operatorId, "operator");

    const unauthenticatedResponse = await fetch(
      `${API_URL}/api/v1/organizations`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Must Not Be Created",
          firstAdminName: "Test Admin",
        }),
      },
    );

    assert.equal(
      unauthenticatedResponse.status,
      401,
      "Unauthenticated requests must be rejected",
    );

    for (const token of [adminToken, operatorToken]) {
      const response = await fetch(
        `${API_URL}/api/v1/organizations`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: "Must Not Be Created",
            firstAdminName: "Test Admin",
          }),
        },
      );

      assert.equal(
        response.status,
        403,
        "Only the Platform Owner may create organizations",
      );
    }
  } finally {
    if (adminToken) await deleteSession(adminToken);
    if (operatorToken) await deleteSession(operatorToken);

    await db.query(
      "DELETE FROM users WHERE id = ANY($1::uuid[])",
      [[adminId, operatorId]],
    );
  }
});
test("Platform Owner can create an organization and activate its first admin", async () => {
  const ownerId = randomUUID();
  let ownerToken;
  let organizationId;
  let invitedUserId;

  try {
    await db.query(
      `INSERT INTO users (id, name, role, active)
       VALUES ($1, 'Organization Creation Test Owner', 'owner', TRUE)`,
      [ownerId],
    );

    ownerToken = await createSession(ownerId, "owner");

    const createResponse = await fetch(
      `${API_URL}/api/v1/organizations`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: `Organization Test ${ownerId}`,
          firstAdminName: "Organization First Admin Test",
        }),
      },
    );

    assert.equal(
      createResponse.status,
      201,
      "Platform Owner should be able to create an organization",
    );

    const created = await createResponse.json();
    organizationId = created.organizationId;
    invitedUserId = created.userId;

    assert.ok(organizationId);
    assert.ok(invitedUserId);
    assert.ok(created.invitationCode);
    assert.ok(Number.isFinite(Date.parse(created.expiresAt)));

    const organizationResult = await db.query(
      "SELECT id, name, active FROM organizations WHERE id = $1",
      [organizationId],
    );

    assert.equal(organizationResult.rowCount, 1);
    assert.equal(organizationResult.rows[0].active, true);

    const userResult = await db.query(
      "SELECT id, active FROM users WHERE id = $1",
      [invitedUserId],
    );

    assert.equal(userResult.rowCount, 1);
    assert.equal(userResult.rows[0].active, false);

    const membershipResult = await db.query(
      `SELECT role, active
       FROM organization_members
       WHERE organization_id = $1 AND user_id = $2`,
      [organizationId, invitedUserId],
    );

    assert.equal(membershipResult.rowCount, 1);
    assert.equal(membershipResult.rows[0].role, "admin");
    assert.equal(membershipResult.rows[0].active, false);

    const activationResponse = await fetch(
      `${API_URL}/api/v1/invitations/activate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: created.invitationCode,
          password: "TestPassword-2026-Safe",
        }),
      },
    );

    assert.equal(
      activationResponse.status,
      200,
      "The first admin should be able to activate their invitation",
    );

    const activatedUserResult = await db.query(
      "SELECT active FROM users WHERE id = $1",
      [invitedUserId],
    );

    assert.equal(activatedUserResult.rows[0].active, true);

    const activatedMembershipResult = await db.query(
      `SELECT active
       FROM organization_members
       WHERE organization_id = $1 AND user_id = $2`,
      [organizationId, invitedUserId],
    );

    assert.equal(activatedMembershipResult.rows[0].active, true);
  } finally {
    if (ownerToken) {
      await deleteSession(ownerToken);
    }

    if (organizationId) {
      await db.query(
        "DELETE FROM organizations WHERE id = $1",
        [organizationId],
      );
    }

    if (invitedUserId) {
      await db.query(
        "DELETE FROM users WHERE id = $1",
        [invitedUserId],
      );
    }

    await db.query(
      "DELETE FROM users WHERE id = $1",
      [ownerId],
    );
  }
});
test.after(async () => {
  await db.end();
});

test("operators and organization admins cannot access another organization's work", async () => {
  const organizationAId = randomUUID();
  const organizationBId = randomUUID();
  const adminAId = randomUUID();
  const operatorAId = randomUUID();
  const adminBId = randomUUID();
  const operatorBId = randomUUID();
  const workspaceAId = randomUUID();
  const workspaceBId = randomUUID();
  let adminAToken;
  let operatorAToken;

  try {
    await db.query(
      `INSERT INTO users (id, name, role, active)
       VALUES
         ($1, 'Isolation Org A Admin', 'operator', TRUE),
         ($2, 'Isolation Org A Operator', 'operator', TRUE),
         ($3, 'Isolation Org B Admin', 'operator', TRUE),
         ($4, 'Isolation Org B Operator', 'operator', TRUE)`,
      [adminAId, operatorAId, adminBId, operatorBId],
    );
    await db.query(
      `INSERT INTO organizations (id, name, active)
       VALUES
         ($1, 'Isolation Test Organization A', TRUE),
         ($2, 'Isolation Test Organization B', TRUE)`,
      [organizationAId, organizationBId],
    );
    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, active)
       VALUES
         ($1, $2, 'admin', TRUE),
         ($1, $3, 'operator', TRUE),
         ($4, $5, 'admin', TRUE),
         ($4, $6, 'operator', TRUE)`,
      [organizationAId, adminAId, operatorAId, organizationBId, adminBId, operatorBId],
    );
    await db.query(
      `INSERT INTO workspaces (id, name, type, owner_id, organization_id, active)
       VALUES
         ($1, 'Org A Private Workspace', 'worker', $2, $3, TRUE),
         ($4, 'Org B Private Workspace', 'worker', $5, $6, TRUE)`,
      [workspaceAId, operatorAId, organizationAId, workspaceBId, operatorBId, organizationBId],
    );

    adminAToken = await createSession(adminAId, "operator");
    operatorAToken = await createSession(operatorAId, "operator");

    const adminHeaders = { Authorization: `Bearer ${adminAToken}` };
    const operatorHeaders = { Authorization: `Bearer ${operatorAToken}` };

    const adminOrgWorkspaces = await fetch(
      `${API_URL}/api/v1/organizations/${organizationAId}/workspaces`,
      { headers: adminHeaders },
    );
    assert.equal(adminOrgWorkspaces.status, 200);
    const adminWorkspaceRows = await adminOrgWorkspaces.json();
    assert.deepEqual(adminWorkspaceRows.map((row) => row.id), [workspaceAId]);

    const foreignOrgWorkspaces = await fetch(
      `${API_URL}/api/v1/organizations/${organizationBId}/workspaces`,
      { headers: adminHeaders },
    );
    assert.equal(foreignOrgWorkspaces.status, 403);

    const operatorWorkspaces = await fetch(
      `${API_URL}/api/v1/organizations/${organizationAId}/workspaces`,
      { headers: operatorHeaders },
    );
    assert.equal(operatorWorkspaces.status, 200);
    const operatorWorkspaceRows = await operatorWorkspaces.json();
    assert.deepEqual(operatorWorkspaceRows.map((row) => row.id), [workspaceAId]);

    const foreignWorkspaceById = await fetch(
      `${API_URL}/api/v1/workspaces/${workspaceBId}`,
      { headers: operatorHeaders },
    );
    assert.equal(foreignWorkspaceById.status, 404);

    const globalUsers = await fetch(`${API_URL}/api/v1/users`, { headers: adminHeaders });
    assert.equal(globalUsers.status, 403);

    const sameOrgUser = await fetch(
      `${API_URL}/api/v1/users/${operatorAId}`,
      { headers: adminHeaders },
    );
    assert.equal(sameOrgUser.status, 200);

    const foreignOrgUser = await fetch(
      `${API_URL}/api/v1/users/${operatorBId}`,
      { headers: adminHeaders },
    );
    assert.equal(foreignOrgUser.status, 404);

    const sameOrgMembers = await fetch(
      `${API_URL}/api/v1/organizations/${organizationAId}/members`,
      { headers: adminHeaders },
    );
    assert.equal(sameOrgMembers.status, 200);
    const members = await sameOrgMembers.json();
    assert.deepEqual(
      members.map((member) => member.name).sort(),
      ["Isolation Org A Admin", "Isolation Org A Operator"],
    );

    const foreignOrgMembers = await fetch(
      `${API_URL}/api/v1/organizations/${organizationBId}/members`,
      { headers: adminHeaders },
    );
    assert.equal(foreignOrgMembers.status, 403);
  } finally {
    if (adminAToken) await deleteSession(adminAToken);
    if (operatorAToken) await deleteSession(operatorAToken);
    await db.query("DELETE FROM workspaces WHERE id = ANY($1::uuid[])", [[workspaceAId, workspaceBId]]);
    await db.query("DELETE FROM organization_members WHERE organization_id = ANY($1::uuid[])", [[organizationAId, organizationBId]]);
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[organizationAId, organizationBId]]);
    await db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[adminAId, operatorAId, adminBId, operatorBId]]);
  }
});