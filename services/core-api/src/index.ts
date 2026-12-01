import { createServer } from "node:http";

import { login } from "./auth/auth.login.js";
import { deleteSession } from "./auth/auth.service.js";
import { requireSession } from "./auth/auth.guard.js";
import {
  createUserInvitation,
  createOrganizationInvitation,
  createOrganizationWithFirstAdminInvitation,
} from "./auth/invitation.service.js";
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
  getUserByIdForOrganizationAdmin,
  getUsers,
} from "./user/user.service.js";

import {
  getOrganizationForMember,
  getOrganizationsForMember,
  getOrganizationMembers,
} from "./organization/organization.service.js";

import {
  checkGlobalPhoneDuplicate,
} from "./phone/phone-registry.service.js";

import {
  createWorkspace,
  getWorkspaceById,
  getWorkspaces,
  getWorkspacesForOrganization,
  deleteWorkspaceForOrganizationAdmin,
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
    if (url === "/api/v1/auth/me" && method === "GET") {
      sendJson(response, 200, {
        userId: session.userId,
        role: session.role,
      });
      return;
    }

    if (url === "/api/v1/organizations" && method === "GET") {
      const organizations = await getOrganizationsForMember(session.userId);
      sendJson(response, 200, organizations);
      return;
    }
        // Check whether a phone number exists in the global registry.
    if (
      url === "/api/v1/phones/check-duplicate" &&
      method === "POST"
    ) {
      let body: {
        phone?: unknown;
        organizationId?: unknown;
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
        typeof body.phone !== "string" ||
        typeof body.organizationId !== "string" ||
        !body.phone.trim() ||
        !isValidUuid(body.organizationId)
      ) {
        sendJson(response, 400, {
          error: "Valid phone and organizationId are required",
        });
        return;
      }

      const organization = await getOrganizationForMember(
        body.organizationId,
        session.userId,
      );

      if (!organization) {
        sendJson(response, 403, {
          error: "Organization access denied",
        });
        return;
      }

      try {
        const result = await checkGlobalPhoneDuplicate(body.phone);
        sendJson(response, 200, result);
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "Invalid phone number"
        ) {
          sendJson(response, 400, {
            error: "Invalid phone number",
          });
          return;
        }

        throw error;
      }

      return;
    }
    // Create an organization and invite its first administrator.
    if (
      url === "/api/v1/organizations" &&
      method === "POST"
    ) {
      if (session.role !== "owner") {
        sendJson(response, 403, {
          error: "Only the Platform Owner can create organizations",
        });
        return;
      }

      let body: {
        name?: string;
        firstAdminName?: string;
        firstAdminUsername?: unknown;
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
      const firstAdminName = body.firstAdminName?.trim();
      const firstAdminUsername = typeof body.firstAdminUsername === "string"
        ? body.firstAdminUsername.trim()
        : undefined;

      if (
        !name ||
        name.length > 255 ||
        !firstAdminName ||
        firstAdminName.length > 255 ||
        (body.firstAdminUsername !== undefined &&
          (typeof body.firstAdminUsername !== "string" ||
            !firstAdminUsername || firstAdminUsername.length > 32))
      ) {
        sendJson(response, 400, {
          error: "Valid organization name and firstAdminName are required",
        });
        return;
      }

      try {
        const result =
          await createOrganizationWithFirstAdminInvitation(
            name,
            firstAdminName,
            session.userId,
            firstAdminUsername,
          );

        sendJson(response, 201, {
          organizationId: result.organizationId,
          userId: result.userId,
          username: result.username,
          invitationCode: result.code,
          expiresAt: result.expiresAt,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Internal server error";
        if (message === "Platform Owner access required") {
          sendJson(response, 403, { error: message });
        } else if (message === "Organization name must be between 1 and 255 characters" || message === "User name must be between 1 and 255 characters" || message.startsWith("Username must be")) {
          sendJson(response, 400, { error: message });
        } else if (message === "Username already exists") {
          sendJson(response, 409, { error: message });
        } else {
          throw error;
        }
      }
      return;
    }
    const organizationMembersMatch = url?.match(/^\/api\/v1\/organizations\/([^/]+)\/members$/);
    if (organizationMembersMatch && method === "GET") {
      const organizationId = organizationMembersMatch[1];
      if (!organizationId || !isValidUuid(organizationId)) {
        sendJson(response, 400, { error: "Invalid organization ID" });
        return;
      }

      try {
        const members = await getOrganizationMembers(organizationId, session.userId);
        sendJson(response, 200, members);
      } catch (error) {
        if (error instanceof Error && error.message === "Organization access denied") {
          sendJson(response, 403, { error: "Active organization admin access required" });
          return;
        }
        throw error;
      }
      return;
    }

    const organizationWorkspacesMatch = url?.match(/^\/api\/v1\/organizations\/([^/]+)\/workspaces$/);
    if (organizationWorkspacesMatch) {
      const organizationId = organizationWorkspacesMatch[1];
      if (!organizationId || !isValidUuid(organizationId)) {
        sendJson(response, 400, { error: "Invalid organization ID" });
        return;
      }

      if (method === "GET") {
        const organization = await getOrganizationForMember(organizationId, session.userId);
        if (!organization) {
          sendJson(response, 403, { error: "Organization access denied" });
          return;
        }
        const workspaces = await getWorkspacesForOrganization(organizationId, session.userId);
        sendJson(response, 200, workspaces);
        return;
      }

      if (method === "POST") {
        let body: { name?: unknown; type?: unknown; ownerId?: unknown };
        try {
          body = (await readJsonBody(request)) as typeof body;
        } catch (error) {
          sendJson(response, error instanceof Error && error.message === "Request body too large" ? 413 : 400, { error: "Invalid request body" });
          return;
        }

        if (
          typeof body.name !== "string" ||
          !body.name.trim() ||
          body.name.trim().length > 120 ||
          (body.type !== "master" && body.type !== "worker") ||
          typeof body.ownerId !== "string" ||
          !isValidUuid(body.ownerId)
        ) {
          sendJson(response, 400, { error: "Valid name, type and ownerId are required" });
          return;
        }

        try {
          const workspace = await createWorkspace(
            body.name.trim(),
            body.type,
            body.ownerId,
            organizationId,
            session.userId,
          );
          sendJson(response, 201, workspace);
        } catch (error) {
          if (error instanceof Error && error.message.startsWith("Organization access denied")) {
            sendJson(response, 403, { error: "Active organization admin access required" });
            return;
          }
          throw error;
        }
        return;
      }
    }
    // Invite an operator to a specific organization.
    const organizationInvitationMatch = url?.match(/^\/api\/v1\/organizations\/([^/]+)\/invitations$/);
    if (organizationInvitationMatch && method === "POST") {
      const organizationId = organizationInvitationMatch[1];
      if (!organizationId) {
        sendJson(response, 400, { error: "Invalid organization ID" });
        return;
      }
      if (!isValidUuid(organizationId)) {
        sendJson(response, 400, { error: "Invalid organization ID" });
        return;
      }

      let body: { name?: unknown; role?: unknown; username?: unknown };
      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(response, error instanceof Error && error.message === "Request body too large" ? 413 : 400, { error: "Invalid request body" });
        return;
      }

      if (body.role !== undefined && body.role !== "operator") {
        sendJson(response, 403, { error: "Only operator invitations are allowed" });
        return;
      }
      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 255) {
        sendJson(response, 400, { error: "Valid name is required" });
        return;
      }
      if (body.username !== undefined &&
          (typeof body.username !== "string" || !body.username.trim() || body.username.trim().length > 32)) {
        sendJson(response, 400, { error: "Valid username is required" });
        return;
      }

      try {
        const invitation = await createOrganizationInvitation(
          body.name,
          organizationId,
          "operator",
          session.userId,
          typeof body.username === "string" ? body.username.trim() : undefined,
        );
        sendJson(response, 201, {
          userId: invitation.userId,
          username: invitation.username,
          invitationCode: invitation.code,
          expiresAt: invitation.expiresAt,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Internal server error";
        if (message === "Active organization admin access required") {
          sendJson(response, 403, { error: "Active organization admin access required" });
        } else if (message === "Organization not found or inactive") {
          sendJson(response, 404, { error: "Organization not found or inactive" });
        } else if (message === "Only operator invitations are allowed") {
          sendJson(response, 403, { error: message });
        } else if (message.startsWith("Username must be")) {
          sendJson(response, 400, { error: message });
        } else if (message === "Username already exists") {
          sendJson(response, 409, { error: message });
        } else {
          throw error;
        }
      }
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
        // Delete a workspace only through its active organization administrator.
    if (
      url?.startsWith("/api/v1/workspaces/") &&
      method === "DELETE"
    ) {
      const workspaceId = url.slice("/api/v1/workspaces/".length);
      if (!isValidUuid(workspaceId)) {
        sendJson(response, 400, { error: "Valid workspace ID is required" });
        return;
      }

      const deleted = await deleteWorkspaceForOrganizationAdmin(
        workspaceId,
        session.userId,
      );
      if (!deleted) {
        sendJson(response, 404, { error: "Workspace not found or access denied" });
        return;
      }

      sendJson(response, 200, { success: true });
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

        // Create a workspace within an organization where the requester is an active admin.
    if (url === "/api/v1/workspaces" && method === "POST") {
      let body: {
        name?: unknown;
        type?: unknown;
        ownerId?: unknown;
        organizationId?: unknown;
      };

      try {
        body = (await readJsonBody(request)) as typeof body;
      } catch (error) {
        sendJson(
          response,
          error instanceof Error && error.message === "Request body too large" ? 413 : 400,
          { error: "Invalid request body" },
        );
        return;
      }

      if (
        typeof body.name !== "string" ||
        !body.name.trim() ||
        body.name.trim().length > 120 ||
        (body.type !== "master" && body.type !== "worker") ||
        typeof body.ownerId !== "string" ||
        !isValidUuid(body.ownerId) ||
        typeof body.organizationId !== "string" ||
        !isValidUuid(body.organizationId)
      ) {
        sendJson(response, 400, {
          error: "Valid name, type, ownerId and organizationId are required",
        });
        return;
      }

      try {
        const workspace = await createWorkspace(
          body.name.trim(),
          body.type,
          body.ownerId,
          body.organizationId,
          session.userId,
        );
        sendJson(response, 201, workspace);
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("Organization access denied")) {
          sendJson(response, 403, { error: "Active organization admin access required" });
          return;
        }
        throw error;
      }

      return;
    }

    // Retrieve a user only when they are the requester, the platform owner,
    // or a member of an organization administered by the requester.
    if (url?.startsWith("/api/v1/users/") && method === "GET") {
      const userId = url.slice("/api/v1/users/".length);
      if (!isValidUuid(userId)) {
        sendJson(response, 400, { error: "Valid user ID is required" });
        return;
      }

      const user =
        userId === session.userId || session.role === "owner"
          ? await getUserById(userId)
          : await getUserByIdForOrganizationAdmin(userId, session.userId);

      if (!user) {
        sendJson(response, 404, { error: "User not found" });
        return;
      }

      sendJson(response, 200, user);
      return;
    }

    // Only the Platform Owner may list users across the platform.
    if (url === "/api/v1/users" && method === "GET") {
      if (session.role !== "owner") {
        sendJson(response, 403, { error: "Platform Owner access required" });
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
      if (session.role !== "owner") {
        sendJson(response, 403, {
          error: "Only the Platform Owner can invite platform administrators",
        });
        return;
      }

      let body: {
        name?: string;
        role?: "admin" | "operator";
        username?: unknown;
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
      const username = typeof body.username === "string" ? body.username.trim() : undefined;

      if (!name || name.length > 255 || !body.role ||
          (body.username !== undefined &&
            (typeof body.username !== "string" || !username || username.length > 32))) {
        sendJson(response, 400, {
          error: "Valid name and role are required",
        });
        return;
      }

      if (body.role !== "admin") {
        sendJson(response, 400, {
          error: "Only platform admin invitations are allowed here",
        });
        return;
      }

      try {
        const invitation = await createUserInvitation(
          name,
          body.role,
          session.userId,
          username,
        );

        // Return the code only at creation time.
        // Deliver it securely to the intended recipient.
        sendJson(response, 201, {
          userId: invitation.userId,
          username: invitation.username,
          invitationCode: invitation.code,
          expiresAt: invitation.expiresAt,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Internal server error";
        if (message.startsWith("Username must be")) {
          sendJson(response, 400, { error: message });
        } else if (message === "Username already exists") {
          sendJson(response, 409, { error: message });
        } else {
          throw error;
        }
      }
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

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `MOMENTUM Core API running on http://localhost:${PORT}`,
  );
});