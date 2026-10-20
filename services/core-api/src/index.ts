import { createServer } from "node:http";

import { login } from "./auth/auth.login.js";
import { deleteSession } from "./auth/auth.service.js";
import { requireSession } from "./auth/auth.guard.js";
import { createUserInvitation } from "./auth/invitation.service.js";
import { activateInvitation } from "./auth/invitation-activation.service.js";
import { canManageDeviceStatus } from "./device/device.permissions.js";

import {
  registerDevice,
  getDevicesForUser,
  updateDeviceStatus,
} from "./device/device.service.js";

import { db } from "./db/database.js";

import {
  getUserById,
  getUsers,
} from "./user/user.service.js";

import {
  createWorkspace,
  getWorkspaceById,
  getWorkspaces,
} from "./workspace/workspace.service.js";

const PORT = Number(process.env.PORT ?? 3000);
const API_VERSION = "v1";
const MAX_BODY_SIZE = 1024 * 1024;

function sendJson(
  response: import("node:http").ServerResponse,
  statusCode: number,
  data: unknown,
): void {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });

  response.end(JSON.stringify(data));
}

function readJsonBody(
  request: import("node:http").IncomingMessage,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";
    let settled = false;

    request.on("data", (chunk: Buffer | string) => {
      if (settled) return;

      body += chunk.toString();

      if (Buffer.byteLength(body, "utf8") > MAX_BODY_SIZE) {
        settled = true;
        reject(new Error("Request body too large"));
        request.resume();
      }
    });

    request.on("end", () => {
      if (settled) return;

      settled = true;

      if (!body.trim()) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });

    request.on("error", (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

const server = createServer(async (request, response) => {
  const url = request.url?.split("?")[0];
  const method = request.method;

  try {
    if (url === "/health" && method === "GET") {
      sendJson(response, 200, {
        service: "MOMENTUM Core API",
        status: "healthy",
        version: "0.1.0",
      });
      return;
    }

    // Activate an account using a one-time invitation code.
    if (
      url === "/api/v1/invitations/activate" &&
      method === "POST"
    ) {
      let body: {
        code?: string;
        password?: string;
      };

      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(
          response,
          error instanceof Error &&
            error.message === "Request body too large"
            ? 413
            : 400,
          { error: "Invalid request body" },
        );
        return;
      }

      if (
        typeof body.code !== "string" ||
        typeof body.password !== "string"
      ) {
        sendJson(response, 400, {
          error: "code and password are required",
        });
        return;
      }

      const activated = await activateInvitation(
        body.code,
        body.password,
      );

      if (!activated) {
        sendJson(response, 400, {
          error: "Invitation is invalid, expired or already used",
        });
        return;
      }

      sendJson(response, 200, {
        success: true,
        message: "Account activated. You can now log in.",
      });
      return;
    }

    // Log in.
    if (
      url === "/api/v1/auth/login" &&
      method === "POST"
    ) {
      let body: {
        userId?: string;
        password?: string;
      };

      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(
          response,
          error instanceof Error &&
            error.message === "Request body too large"
            ? 413
            : 400,
          { error: "Invalid request body" },
        );
        return;
      }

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

      const token = await login(
        body.userId.trim(),
        body.password,
      );

      if (!token) {
        sendJson(response, 401, {
          error: "Invalid credentials or inactive user",
        });
        return;
      }

      sendJson(response, 200, { token });
      return;
    }

    // All remaining routes require authentication.
    const session = await requireSession(
      request.headers.authorization,
    );

    if (!session) {
      sendJson(response, 401, {
        error: "Authentication required",
      });
      return;
    }

    if (url === "/api/v1/auth/logout" && method === "POST") {
      const header = request.headers.authorization;
      const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
      if (token) await deleteSession(token);
      sendJson(response, 200, { success: true });
      return;
    }

    // List devices belonging to the authenticated user.
    if (
      url === "/api/v1/devices" &&
      method === "GET"
    ) {
      const devices = await getDevicesForUser(
        session.userId,
      );

      sendJson(response, 200, devices);
      return;
    }

    // Register a pending device.
    if (
      url === "/api/v1/devices" &&
      method === "POST"
    ) {
      let body: {
        name?: string;
        workspaceId?: string;
      };

      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(
          response,
          error instanceof Error &&
            error.message === "Request body too large"
            ? 413
            : 400,
          { error: "Invalid request body" },
        );
        return;
      }

      const name = body.name?.trim();
      const workspaceId = body.workspaceId;

      if (
        !name ||
        name.length > 120 ||
        typeof workspaceId !== "string" ||
        !isValidUuid(workspaceId)
      ) {
        sendJson(response, 400, {
          error: "Valid name and workspaceId are required",
        });
        return;
      }

      try {
        const device = await registerDevice(
          name,
          session.userId,
          workspaceId,
        );

        sendJson(response, 201, device);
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

        throw error;
      }

      return;
    }
    // Owners can activate pending devices or revoke device access.
    if (
      url?.startsWith("/api/v1/devices/") &&
      url.endsWith("/status") &&
      method === "PATCH"
    ) {
      if (!canManageDeviceStatus(session.role)) {
        sendJson(response, 403, {
          error: "Insufficient permissions",
        });
        return;
      }

      const deviceId = url.slice(
        "/api/v1/devices/".length,
        -"/status".length,
      );

      if (!isValidUuid(deviceId)) {
        sendJson(response, 400, {
          error: "Valid device ID is required",
        });
        return;
      }

      let body: { status?: string };

      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(
          response,
          error instanceof Error &&
            error.message === "Request body too large"
            ? 413
            : 400,
          { error: "Invalid request body" },
        );
        return;
      }

      if (body.status !== "active" && body.status !== "revoked") {
        sendJson(response, 400, {
          error: "Status must be active or revoked",
        });
        return;
      }

      const device = await updateDeviceStatus(
        deviceId,
        session.userId,
        body.status,
      );

      if (!device) {
        sendJson(response, 404, {
          error: "Device not found or already revoked",
        });
        return;
      }

      sendJson(response, 200, device);
      return;
    }
    // Delete a workspace owned by the current user.
    if (
      url?.startsWith("/api/v1/workspaces/") &&
      method === "DELETE"
    ) {
      if (
        session.role !== "owner" &&
        session.role !== "admin"
      ) {
        sendJson(response, 403, {
          error: "Insufficient permissions",
        });
        return;
      }

      const workspaceId = url.slice(
        "/api/v1/workspaces/".length,
      );

      if (!isValidUuid(workspaceId)) {
        sendJson(response, 400, {
          error: "Valid workspace ID is required",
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

      sendJson(response, 200, {
        success: true,
      });
      return;
    }

    // Get a workspace owned by the current user.
    if (
      url?.startsWith("/api/v1/workspaces/") &&
      method === "GET"
    ) {
      const workspaceId = url.slice(
        "/api/v1/workspaces/".length,
      );

      if (!isValidUuid(workspaceId)) {
        sendJson(response, 400, {
          error: "Valid workspace ID is required",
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

    // List the current user's workspaces.
    if (
      url === "/api/v1/workspaces" &&
      method === "GET"
    ) {
      const workspaces = await getWorkspaces(
        session.userId,
      );

      sendJson(response, 200, workspaces);
      return;
    }

    // Create a workspace.
    if (
      url === "/api/v1/workspaces" &&
      method === "POST"
    ) {
      if (
        session.role !== "owner" &&
        session.role !== "admin"
      ) {
        sendJson(response, 403, {
          error: "Insufficient permissions",
        });
        return;
      }

      let body: {
        name?: string;
        type?: "master" | "worker";
        ownerId?: string;
      };

      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(
          response,
          error instanceof Error &&
            error.message === "Request body too large"
            ? 413
            : 400,
          { error: "Invalid request body" },
        );
        return;
      }

      const name = body.name?.trim();

      if (
        !name ||
        name.length > 120 ||
        !body.type ||
        !body.ownerId ||
        !isValidUuid(body.ownerId)
      ) {
        sendJson(response, 400, {
          error: "Valid name, type and ownerId are required",
        });
        return;
      }

      if (
        body.type !== "master" &&
        body.type !== "worker"
      ) {
        sendJson(response, 400, {
          error: "type must be master or worker",
        });
        return;
      }

      // Prevent an admin from creating a workspace for
      // an arbitrary owner.
      if (
        session.role === "admin" &&
        body.ownerId !== session.userId
      ) {
        sendJson(response, 403, {
          error: "Admins can only create their own workspaces",
        });
        return;
      }

      const owner = await getUserById(body.ownerId);

      if (!owner || !owner.active) {
        sendJson(response, 404, {
          error: "Owner not found or inactive",
        });
        return;
      }

      const workspace = await createWorkspace(
        name,
        body.type,
        body.ownerId,
      );

      sendJson(response, 201, workspace);
      return;
    }

    // Retrieve a user. Non-privileged users may only
    // retrieve their own record.
    if (
      url?.startsWith("/api/v1/users/") &&
      method === "GET"
    ) {
      const userId = url.slice(
        "/api/v1/users/".length,
      );

      if (!isValidUuid(userId)) {
        sendJson(response, 400, {
          error: "Valid user ID is required",
        });
        return;
      }

      if (
        session.role === "operator" &&
        userId !== session.userId
      ) {
        sendJson(response, 403, {
          error: "Insufficient permissions",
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

    // List users.
    if (
      url === "/api/v1/users" &&
      method === "GET"
    ) {
      if (
        session.role !== "owner" &&
        session.role !== "admin"
      ) {
        sendJson(response, 403, {
          error: "Insufficient permissions",
        });
        return;
      }

      const users = await getUsers();

      sendJson(response, 200, users);
      return;
    }

    // Create an inactive user and issue an invitation.
    if (
      url === "/api/v1/users" &&
      method === "POST"
    ) {
      if (
        session.role !== "owner" &&
        session.role !== "admin"
      ) {
        sendJson(response, 403, {
          error: "Insufficient permissions",
        });
        return;
      }

      let body: {
        name?: string;
        role?: "owner" | "admin" | "operator";
      };

      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(
          response,
          error instanceof Error &&
            error.message === "Request body too large"
            ? 413
            : 400,
          { error: "Invalid request body" },
        );
        return;
      }

      const name = body.name?.trim();

      if (!name || name.length > 255 || !body.role) {
        sendJson(response, 400, {
          error: "Valid name and role are required",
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

      // Admins can only invite operators.
      if (
        session.role === "admin" &&
        body.role !== "operator"
      ) {
        sendJson(response, 403, {
          error: "Admins can only invite operators",
        });
        return;
      }

      const invitation = await createUserInvitation(
        name,
        body.role,
        session.userId,
      );

      // Return the code only at creation time.
      // Deliver it securely to the intended recipient.
      sendJson(response, 201, {
        userId: invitation.userId,
        invitationCode: invitation.code,
        expiresAt: invitation.expiresAt,
      });
      return;
    }

    if (url === "/api/v1" && method === "GET") {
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
  } catch (error) {
    console.error("API request failed:", error);

    if (!response.headersSent) {
      sendJson(response, 500, {
        error: "Internal server error",
      });
    } else {
      response.end();
    }
  }
});

server.listen(PORT, () => {
  console.log(
    `MOMENTUM Core API running on http://localhost:${PORT}`,
  );
});