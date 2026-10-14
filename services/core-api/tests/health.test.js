
import test from "node:test";
import assert from "node:assert/strict";

test("API health endpoint returns healthy status", async () => {
  const response = await fetch("http://localhost:3000/health");

  assert.equal(response.status, 200);

  const body = await response.json();

  assert.equal(body.service, "MOMENTUM Core API");
  assert.equal(body.status, "healthy");
});

test("devices endpoint rejects unauthenticated requests", async () => {
  const response = await fetch("http://localhost:3000/api/v1/devices");

  assert.equal(response.status, 401);

  const body = await response.json();
  assert.equal(body.error, "Authentication required");
});
