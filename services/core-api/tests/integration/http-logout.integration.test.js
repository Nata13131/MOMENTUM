import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import "dotenv/config";

assert.equal(
  process.env.DB_NAME,
  "momentum_test",
  "Safety check: test must use momentum_test",
);

const API_URL = "http://localhost:3001";
const { db } = await import("../../dist/db/database.js");
const { createSession, deleteSession } = await import(
  "../../dist/auth/auth.service.js"
);

test("HTTP logout invalidates the session token", async () => {
  const userId = randomUUID();
  let token;

  try {
    await db.query(
      `INSERT INTO users (id, name, role)
       VALUES ($1, 'HTTP Logout Test', 'owner')`,
      [userId],
    );

    token = await createSession(userId, "owner");

    const beforeLogout = await fetch(`${API_URL}/api/v1/devices`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(beforeLogout.status, 200);

    const logoutResponse = await fetch(`${API_URL}/api/v1/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(logoutResponse.status, 200);

    const afterLogout = await fetch(`${API_URL}/api/v1/devices`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(afterLogout.status, 401);

    const body = await afterLogout.json();
    assert.equal(body.error, "Authentication required");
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