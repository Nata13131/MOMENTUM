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
const {
  createSession,
  deleteSession,
} = await import("../../dist/auth/auth.service.js");

const API_URL = process.env.API_URL ?? "http://127.0.0.1:3001";

test("organization operator invitations enforce organization admin access", async () => {
  const ownerId = randomUUID();
  const organizationId = randomUUID();
  const adminId = randomUUID();
  const outsiderId = randomUUID();

  let ownerToken;
  let adminToken;
  let outsiderToken;
  let invitedUserId;

  try {
    await db.query(
      `INSERT INTO users (id, name, role, active)
       VALUES
         ($1, $2, $3, TRUE),
         ($4, $5, $6, TRUE),
         ($7, $8, $9, TRUE)`,
      [
        ownerId,
        "Invitation Test Owner",
        "owner",
        adminId,
        "Invitation Test Admin",
        "admin",
        outsiderId,
        "Invitation Test Outsider",
        "admin",
      ],
    );

    await db.query(
      `INSERT INTO organizations (id, name, active)
       VALUES ($1, $2, TRUE)`,
      [organizationId, "Operator Invitation Test Organization"],
    );

    await db.query(
      `INSERT INTO organization_members
         (organization_id, user_id, role, active)
       VALUES ($1, $2, $3, TRUE)`,
      [organizationId, adminId, "admin"],
    );

    ownerToken = await createSession(ownerId, "owner");
    adminToken = await createSession(adminId, "admin");
    outsiderToken = await createSession(outsiderId, "admin");

    const url =
      API_URL + "/api/v1/organizations/" + organizationId + "/invitations";

    const headers = (token) => ({
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    });

    // An active organization admin can invite an operator.
    const response = await fetch(url, {
      method: "POST",
      headers: headers(adminToken),
      body: JSON.stringify({
        name: "Invited Operator Test",
      }),
    });

    assert.equal(
      response.status,
      201,
      "Active organization admin should invite an operator",
    );

    const invitation = await response.json();
    invitedUserId = invitation.userId;

    assert.ok(invitedUserId, "Invitation should contain the user ID");
    assert.ok(invitation.invitationCode, "Invitation should contain a code");
    assert.ok(Number.isFinite(Date.parse(invitation.expiresAt)));

    // The invited user and organization membership must initially be inactive.
    const result = await db.query(
      `SELECT
         u.role AS user_role,
         u.active AS user_active,
         om.role AS membership_role,
         om.active AS membership_active,
         ui.organization_id,
         ui.organization_role AS invitation_role
       FROM users u
       JOIN organization_members om ON om.user_id = u.id
       JOIN user_invitations ui ON ui.user_id = u.id
       WHERE u.id = $1`,
      [invitedUserId],
    );

    assert.equal(result.rowCount, 1);
    assert.equal(result.rows[0].user_role, "operator");
    assert.equal(result.rows[0].user_active, false);
    assert.equal(result.rows[0].membership_role, "operator");
    assert.equal(result.rows[0].membership_active, false);
    assert.equal(result.rows[0].organization_id, organizationId);
    assert.equal(result.rows[0].invitation_role, "operator");

    // Activate the invited operator's account.
    const activationResponse = await fetch(
      API_URL + "/api/v1/invitations/activate",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          code: invitation.invitationCode,
          password: "TestPassword-2026-Safe",
        }),
      },
    );

    assert.equal(
      activationResponse.status,
      200,
      "Invited operator should be able to activate their account",
    );

    const activationBody = await activationResponse.json();

    assert.equal(activationBody.success, true);
    const reusedInvitationResponse = await fetch(
      API_URL + "/api/v1/invitations/activate",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          code: invitation.invitationCode,
          password: "TestPassword-2026-Safe",
        }),
      },
    );

    assert.equal(
      reusedInvitationResponse.status,
      400,
      "An already used invitation must not be accepted again",
    );

    // Verify account activation, membership activation and invitation usage.
    const activatedResult = await db.query(
      `SELECT
         u.active AS user_active,
         om.active AS membership_active,
         ui.used_at
       FROM users u
       JOIN organization_members om ON om.user_id = u.id
       JOIN user_invitations ui ON ui.user_id = u.id
       WHERE u.id = $1`,
      [invitedUserId],
    );

    assert.equal(activatedResult.rowCount, 1);

    assert.equal(
      activatedResult.rows[0].user_active,
      true,
      "User should be active after successful invitation activation",
    );

    assert.equal(
      activatedResult.rows[0].membership_active,
      true,
      "Organization membership should be active after activation",
    );

    assert.ok(
      activatedResult.rows[0].used_at,
      "Invitation used_at should be set after successful activation",
    );

    // An organization admin must not be allowed to invite another admin.
    const adminResponse = await fetch(url, {
      method: "POST",
      headers: headers(adminToken),
      body: JSON.stringify({
        name: "Forbidden Admin Invite",
        role: "admin",
      }),
    });

    assert.equal(
      adminResponse.status,
      403,
      "Admin must not invite another admin",
    );

    // An admin who is not a member of this organization must be denied.
    const outsiderResponse = await fetch(url, {
      method: "POST",
      headers: headers(outsiderToken),
      body: JSON.stringify({
        name: "Forbidden Outsider Invite",
      }),
    });

    assert.equal(
      outsiderResponse.status,
      403,
      "Non-member admin must be denied",
    );
  } finally {
    if (ownerToken) {
      await deleteSession(ownerToken);
    }

    if (adminToken) {
      await deleteSession(adminToken);
    }

    if (outsiderToken) {
      await deleteSession(outsiderToken);
    }

    await db.query(
      "DELETE FROM organizations WHERE id = $1",
      [organizationId],
    );

    if (invitedUserId) {
      await db.query(
        "DELETE FROM users WHERE id = $1",
        [invitedUserId],
      );
    }

    await db.query(
      "DELETE FROM users WHERE id = ANY($1::uuid[])",
      [[ownerId, adminId, outsiderId]],
    );
  }
});

test.after(async () => {
  await db.end();
});