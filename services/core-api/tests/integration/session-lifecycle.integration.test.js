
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
const { setPassword } = await import("../../dist/auth/password.service.js");
const { createSession, getSession, deleteSession } = await import(
  "../../dist/auth/auth.service.js"
);

test("session token becomes invalid after deletion", async () => {
  const userId = randomUUID();
  let token;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Session Lifecycle Test', 'owner')`,
      [userId],
    );

    token = await createSession(userId, "owner");

    const session = await getSession(token);
    assert.equal(session?.userId, userId);
    assert.equal(session?.role, "owner");

    await deleteSession(token);

    const deletedSession = await getSession(token);
    assert.equal(deletedSession, undefined);
  } finally {
    if (token) {
      await deleteSession(token);
    }

    await db.query("DELETE FROM users WHERE id = $1", [userId]);
  }
});

test("inactive user session becomes invalid immediately", async () => {
  const userId = randomUUID();
  let token;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'Inactive Session Test', 'owner')`,
      [userId],
    );

    token = await createSession(userId, "owner");

    const beforeDeactivation = await getSession(token);
    assert.equal(beforeDeactivation?.userId, userId);

    await db.query(
      "UPDATE users SET active = FALSE WHERE id = $1",
      [userId],
    );

    const afterDeactivation = await getSession(token);
    assert.equal(afterDeactivation, undefined);
  } finally {
    if (token) {
      await deleteSession(token);
    }

    await db.query("DELETE FROM users WHERE id = $1", [userId]);
  }
}); 
test.after(async () => {
  await db.end();
});

test("changing a password revokes all existing sessions", async () => {
  const userId = randomUUID();
  let token;

  try {
    await db.query(
      `INSERT INTO users (id, name, role, active)
       VALUES ($1, 'Password Session Revocation Test', 'operator', TRUE)`,
      [userId],
    );
    token = await createSession(userId, "operator");
    assert.ok(await getSession(token));

    await setPassword(userId, "test-password-that-is-long-enough");

    assert.equal(await getSession(token), undefined);
  } finally {
    if (token) await deleteSession(token);
    await db.query("DELETE FROM users WHERE id = $1", [userId]);
  }
});