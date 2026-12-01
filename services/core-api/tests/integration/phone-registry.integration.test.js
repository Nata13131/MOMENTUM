import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../../dist/db/database.js";
import { createSession, deleteSession } from "../../dist/auth/auth.service.js";
import { registerGlobalPhone } from "../../dist/phone/phone-registry.service.js";

test("phone duplicate route requires authentication", async () => {
  const response = await fetch(
    "http://127.0.0.1:3001/api/v1/phones/check-duplicate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: "+358401234567",
        organizationId: "00000000-0000-4000-8000-000000000001",
      }),
    },
  );

  assert.equal(response.status, 401);
  const body = await response.json();
  assert.equal(body.error, "Authentication required");
});

test("global phone duplicate checks reveal only existence and require organization membership", async () => {
  assert.equal(process.env.DB_NAME, "momentum_test");
  const userAId = randomUUID();
  const userBId = randomUUID();
  const outsiderId = randomUUID();
  const organizationAId = randomUUID();
  const organizationBId = randomUUID();
  const phone = "1555" + randomUUID().replaceAll("-", "").slice(0, 8);
  let tokenB;

  try {
    await db.query(
      `INSERT INTO users (id, name, role, active)
       VALUES
         ($1, 'Phone Registry User A', 'operator', TRUE),
         ($2, 'Phone Registry User B', 'operator', TRUE),
         ($3, 'Phone Registry Outsider', 'operator', TRUE)`,
      [userAId, userBId, outsiderId],
    );
    await db.query(
      `INSERT INTO organizations (id, name, active)
       VALUES
         ($1, 'Phone Registry Organization A', TRUE),
         ($2, 'Phone Registry Organization B', TRUE)`,
      [organizationAId, organizationBId],
    );
    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, active)
       VALUES ($1, $2, 'operator', TRUE), ($3, $4, 'operator', TRUE)`,
      [organizationAId, userAId, organizationBId, userBId],
    );

    assert.deepEqual(
      await registerGlobalPhone(phone, userAId, organizationAId),
      { duplicate: false },
    );
    await assert.rejects(
      registerGlobalPhone(phone, outsiderId, organizationBId),
      /Organization access denied/,
    );

    tokenB = await createSession(userBId, "operator");
    const response = await fetch(
      "http://127.0.0.1:3001/api/v1/phones/check-duplicate",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + tokenB,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone, organizationId: organizationBId }),
      },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { duplicate: true });
  } finally {
    if (tokenB) await deleteSession(tokenB);
    await db.query("DELETE FROM global_phone_registry WHERE phone_normalized = $1", [phone]);
    await db.query("DELETE FROM organization_members WHERE organization_id = ANY($1::uuid[])", [[organizationAId, organizationBId]]);
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[organizationAId, organizationBId]]);
    await db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[userAId, userBId, outsiderId]]);
  }
});
