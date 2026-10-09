import { createServer } from "node:http";

import { login } from "./auth/auth.login.js";
import { requireSession } from "./auth/auth.guard.js";
import {
  registerDevice,
  getDevicesForUser,
} from "./device/device.service.js";
import { db } from "./db/database.js";

import {
  createUser,
  getUserById,
  getUsers,
} from "./user/user.service.js";

import {
  createWorkspace,
  getWorkspaceById,
  getWorkspaces,
} from "./workspace/workspace.service.js";

const PORT = 3000;
const API_VERSION = "v1";

function sendJson(
  response: import("node:http").ServerResponse,
  statusCode: number,
  data: unknown,
): void {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });

  response.end(JSON.stringify(data));
}

function readJsonBody(
  request: import("node:http").IncomingMessage,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;
    });

    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });

    request.on("error", reject);
  });
}

const server = createServer(async (request, response) => {
  const url = request.url?.split("?")[0];

  if (url === "/health") {
    sendJson(response, 200, {
      service: "MOMENTUM Core API",
      status: "healthy",
      version: "0.1.0",
    });
    return;
  }

  if (url === "/api/v1/auth/login" && request.method === "POST") {
    try {
      const body = (await readJsonBody(request)) as {
        userId?: string;
        password?: string;
      };

      if (
        typeof body.userId !== "string" ||
        typeof body.password !== "string" ||
        !body.userId.trim() ||
        !body.password
      ) {
        sendJson(response, 400, {
          error: "userId and password are required",
        });
        return;
      }

      const token = await login(body.userId.trim(), body.password);

      if (!token) {
        sendJson(response, 401, {
          error: "Invalid credentials or inactive user",
        });
        return;
      }

      sendJson(response, 200, { token });
      return;
    } catch {
      sendJson(response, 400, {
        error: "Invalid JSON",
      });
      return;
    }
  }

  // List devices belonging to the authenticated user.
  if (url === "/api/v1/devices" && request.method === "GET") {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    try {
      const devices = await getDevicesForUser(session.userId);
      sendJson(response, 200, devices);
    } catch {
      sendJson(response, 500, {
        error: "Failed to retrieve devices",
      });
    }

    return;
  }

  // Register a device for a workspace owned by the current user.
  // New devices start as pending; this route does not activate them.
  if (url === "/api/v1/devices" && request.method === "POST") {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    try {
      const body = (await readJsonBody(request)) as {
        name?: string;
        workspaceId?: string;
      };

      const name = body.name?.trim();
      const workspaceId = body.workspaceId;

      if (!name || !workspaceId) {
        sendJson(response, 400, {
          error: "name and workspaceId are required",
        });
        return;
      }

      if (name.length > 120) {
        sendJson(response, 400, {
          error: "name must be 120 characters or fewer",
        });
        return;
      }

      const device = await registerDevice(
        name,
        session.userId,
        workspaceId,
      );

      sendJson(response, 201, device);
      return;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "Workspace not found or access denied"
      ) {
        sendJson(response, 404, {
          error: "Workspace not found or access denied",
        });
        return;
      }

      sendJson(response, 500, {
        error: "Failed to register device",
      });
      return;
    }
  }

  if (
    url?.startsWith("/api/v1/workspaces/") &&
    request.method === "DELETE"
  ) {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    if (session.role !== "owner" && session.role !== "admin") {
      sendJson(response, 403, {
        error: "Insufficient permissions",
      });
      return;
    }

    const workspaceId = url.slice("/api/v1/workspaces/".length);

    if (!workspaceId) {
      sendJson(response, 400, {
        error: "Workspace ID is required",
      });
      return;
    }

    const result = await db.query(
      `DELETE FROM workspaces
       WHERE id = $1 AND owner_id = $2`,
      [workspaceId, session.userId],
    );

    if (result.rowCount === 0) {
      sendJson(response, 404, {
        error: "Workspace not found",
      });
      return;
    }

    sendJson(response, 200, { success: true });
    return;
  }

  if (
    url?.startsWith("/api/v1/workspaces/") &&
    request.method === "GET"
  ) {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    const workspaceId = url.split("/").pop();

    if (!workspaceId) {
      sendJson(response, 400, {
        error: "Workspace ID is required",
      });
      return;
    }

    const workspace = await getWorkspaceById(
      workspaceId,
      session.userId,
    );

    if (!workspace) {
      sendJson(response, 404, {
        error: "Workspace not found",
      });
      return;
    }

    sendJson(response, 200, workspace);
    return;
  }

  if (url === "/api/v1/workspaces" && request.method === "GET") {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    const workspaces = await getWorkspaces(session.userId);
    sendJson(response, 200, workspaces);
    return;
  }

  if (url === "/api/v1/workspaces" && request.method === "POST") {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    if (session.role !== "owner" && session.role !== "admin") {
      sendJson(response, 403, {
        error: "Insufficient permissions",
      });
      return;
    }

    try {
      const body = (await readJsonBody(request)) as {
        name?: string;
        type?: "master" | "worker";
        ownerId?: string;
      };

      if (!body.name || !body.type || !body.ownerId) {
        sendJson(response, 400, {
          error: "name, type and ownerId are required",
        });
        return;
      }

      if (body.type !== "master" && body.type !== "worker") {
        sendJson(response, 400, {
          error: "type must be master or worker",
        });
        return;
      }

      const workspace = await createWorkspace(
        body.name,
        body.type,
        body.ownerId,
      );

      sendJson(response, 201, workspace);
      return;
    } catch {
      sendJson(response, 400, {
        error: "Invalid JSON",
      });
      return;
    }
  }

  if (url?.startsWith("/api/v1/users/") && request.method === "GET") {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    const userId = url.split("/").pop();

    if (!userId) {
      sendJson(response, 400, {
        error: "User ID is required",
      });
      return;
    }

    const user = await getUserById(userId);

    if (!user) {
      sendJson(response, 404, {
        error: "User not found",
      });
      return;
    }

    sendJson(response, 200, user);
    return;
  }

  if (url === "/api/v1/users" && request.method === "GET") {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    if (session.role !== "owner" && session.role !== "admin") {
      sendJson(response, 403, {
        error: "Forbidden",
      });
      return;
    }

    const users = await getUsers();
    sendJson(response, 200, users);
    return;
  }

  if (url === "/api/v1/users" && request.method === "POST") {
    const session = await requireSession(request.headers.authorization);

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    if (session.role !== "owner" && session.role !== "admin") {
      sendJson(response, 403, {
        error: "Insufficient permissions",
      });
      return;
    }

    try {
      const body = (await readJsonBody(request)) as {
        name?: string;
        role?: "owner" | "admin" | "operator";
      };

      if (!body.name || !body.role) {
        sendJson(response, 400, {
          error: "name and role are required",
        });
        return;
      }

      if (
        body.role !== "owner" &&
        body.role !== "admin" &&
        body.role !== "operator"
      ) {
        sendJson(response, 400, {
          error: "role must be owner, admin or operator",
        });
        return;
      }

      const user = await createUser(body.name, body.role);
      sendJson(response, 201, user);
      return;
    } catch {
      sendJson(response, 400, {
        error: "Invalid JSON",
      });
      return;
    }
  }

  if (url === "/api/v1") {
    sendJson(response, 200, {
      service: "MOMENTUM Core API",
      api: API_VERSION,
      status: "ok",
    });
    return;
  }

  sendJson(response, 404, {
    error: "Route not found",
  });
});

server.listen(PORT, () => {
  console.log(`MOMENTUM Core API running on http://localhost:${PORT}`);
});
