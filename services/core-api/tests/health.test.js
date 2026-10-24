
test("device status endpoint rejects unauthenticated requests", async () => {
  const response = await fetch(
    `${API_URL}/api/v1/devices/b0af54f5-555e-48d1-96a4-700e4d80b13e/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "active" }),
    },
  );

  assert.equal(response.status, 401);

  const body = await response.json();
  assert.equal(body.error, "Authentication required");
});
import test from "node:test";
import assert from "node:assert/strict";

const API_URL = process.env.API_URL ?? "http://localhost:3000";

test("API health endpoint returns healthy status", async () => {
  const response = await fetch(`${API_URL}/health`);

  assert.equal(response.status, 200);

  const body = await response.json();

  assert.equal(body.service, "MOMENTUM Core API");
  assert.equal(body.status, "healthy");
});

test("devices endpoint rejects unauthenticated requests", async () => {
  const response = await fetch(`${API_URL}/api/v1/devices`);

  assert.equal(response.status, 401);

  const body = await response.json();
  assert.equal(body.error, "Authentication required");
});

test("devices endpoint rejects an invalid token", async () => {
  const response = await fetch(`${API_URL}/api/v1/devices`, {
    headers: {
      Authorization: "Bearer invalid-test-token",
    },
  });

  assert.equal(response.status, 401);

  const body = await response.json();
  assert.equal(body.error, "Authentication required");
});

test("logout invalidates the session token", async (t) => {
  const token = process.env.MOMENTUM_TEST_TOKEN;

  if (!token) {
    t.skip("Set MOMENTUM_TEST_TOKEN to run the logout test");
    return;
  }

  const headers = {
    Authorization: `Bearer ${token}`,
  };

  const logoutResponse = await fetch(`${API_URL}/api/v1/auth/logout`, {
    method: "POST",
    headers,
  });

  assert.equal(logoutResponse.status, 200);

  const devicesResponse = await fetch(`${API_URL}/api/v1/devices`, {
    headers,
  });

  assert.equal(devicesResponse.status, 401);
});
