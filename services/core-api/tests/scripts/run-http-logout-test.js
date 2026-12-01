import "dotenv/config";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";

const PORT = "3001";
const API_URL = `http://127.0.0.1:${PORT}`;

if (process.env.DB_NAME !== "momentum_test") {
  console.error(
    "Safety check failed: DB_NAME must be momentum_test.",
  );
  process.exit(1);
}

let serverProcess;
let testProcess;
let serverReady = false;

async function waitForServer(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error(
        `Test server exited with code ${serverProcess.exitCode}.`,
      );
    }

    try {
      const response = await fetch(`${API_URL}/health`, {
        signal: AbortSignal.timeout(1000),
      });

      if (response.ok) {
        return;
      }
    } catch {
      // The server may still be starting.
    }

    await delay(250);
  }

  throw new Error("Test server did not become ready in time.");
}

async function stopProcess(child) {
  if (!child || child.exitCode !== null) return;

  child.kill();

  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    delay(5000),
  ]);

  if (child.exitCode === null) {
    child.kill("SIGKILL");
  }
}

try {
  // Refuse to start if port 3001 already has a responding server.
  try {
    await fetch(`${API_URL}/health`, {
      signal: AbortSignal.timeout(1000),
    });

    throw new Error(
      "Port 3001 already has a responding server. Stop it before running this test.",
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("already has a responding server")
    ) {
      throw error;
    }
  }

  serverProcess = spawn(
    process.execPath,
    ["dist/index.js"],
    {
      env: {
        ...process.env,
        DB_NAME: "momentum_test",
        PORT,
      },
      stdio: "inherit",
      windowsHide: true,
    },
  );

  serverProcess.once("error", (error) => {
    console.error("Could not start test server:", error);
  });

  await waitForServer();
  serverReady = true;
  console.log("Test server is ready.");

  testProcess = spawn(
    process.execPath,
    [
      "--test",
      "tests/health.test.js",
      "tests/integration/http-logout.integration.test.js",
            "tests/integration/workspace-access.integration.test.js",
      "tests/integration/organization-invitations.integration.test.js",
      "tests/integration/phone-registry.integration.test.js",
    ],
    {
      env: {
        ...process.env,
        DB_NAME: "momentum_test",
        API_URL,
      },
      stdio: "inherit",
      windowsHide: true,
    },
  );

  const exitCode = await new Promise((resolve, reject) => {
    testProcess.once("error", reject);
    testProcess.once("exit", (code) => resolve(code ?? 1));
  });

  if (exitCode !== 0) {
    process.exitCode = exitCode;
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
} finally {
  if (testProcess && testProcess.exitCode === null) {
    await stopProcess(testProcess);
  }

  if (serverProcess) {
    await stopProcess(serverProcess);
  }

  if (serverReady) {
    console.log("Test server stopped.");
  }
}
