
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

test("logout invalidates the session token", async (t) => {
  const token = process.env.MOMENTUM_TEST_TOKEN;

  if (!token) {
    t.skip("Set MOMENTUM_TEST_TOKEN to run the logout test");
    return;
  }

  const headers = {
    Authorization: `Bearer ${token}`,
  };

  const logoutResponse = await fetch(
    "http://localhost:3000/api/v1/auth/logout",
    {
      method: "POST",
      headers,
    },
  );

  assert.equal(logoutResponse.status, 200);

  const devicesResponse = await fetch(
    "http://localhost:3000/api/v1/devices",
    { headers },
  );

  assert.equal(devicesResponse.status, 401);
});
