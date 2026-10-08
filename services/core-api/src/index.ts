import { createServer } from "node:http";

import { login } from "./auth/auth.login.js";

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
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
    });

    response.end(
      JSON.stringify({
        service: "MOMENTUM Core API",
        status: "healthy",
        version: "0.1.0",
      }),
    );

    return;
  }

  if (url === "/api/v1/auth/login" && request.method === "POST") {
    try {
      const body = (await readJsonBody(request)) as {
        userId?: string;
      };

      if (!body.userId) {
        response.writeHead(400, {
          "Content-Type": "application/json; charset=utf-8",
        });

        response.end(
          JSON.stringify({
            error: "userId is required",
          }),
        );

        return;
      }

      const token = await login(body.userId);

      if (!token) {
        response.writeHead(401, {
          "Content-Type": "application/json; charset=utf-8",
        });

        response.end(
          JSON.stringify({
            error: "Invalid or inactive user",
          }),
        );

        return;
      }

      response.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          token,
        }),
      );

      return;
    } catch {
      response.writeHead(400, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          error: "Invalid JSON",
        }),
      );

      return;
    }
  }

  if (
    url?.startsWith("/api/v1/workspaces/") &&
    request.method === "GET"
  ) {
    const workspaceId = url.split("/").pop();

    if (!workspaceId) {
      response.writeHead(400, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          error: "Workspace ID is required",
        }),
      );

      return;
    }

    const workspace = await getWorkspaceById(workspaceId);

    if (!workspace) {
      response.writeHead(404, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          error: "Workspace not found",
        }),
      );

      return;
    }

    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
    });

    response.end(JSON.stringify(workspace));

    return;
  }

  if (url === "/api/v1/workspaces" && request.method === "GET") {
    const workspaces = await getWorkspaces();

    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
    });

    response.end(JSON.stringify(workspaces));

    return;
  }

  if (url === "/api/v1/workspaces" && request.method === "POST") {
    try {
      const body = (await readJsonBody(request)) as {
        name?: string;
        type?: "master" | "worker";
        ownerId?: string;
      };

      if (!body.name || !body.type || !body.ownerId) {
        response.writeHead(400, {
          "Content-Type": "application/json; charset=utf-8",
        });

        response.end(
          JSON.stringify({
            error: "name, type and ownerId are required",
          }),
        );

        return;
      }

      if (body.type !== "master" && body.type !== "worker") {
        response.writeHead(400, {
          "Content-Type": "application/json; charset=utf-8",
        });

        response.end(
          JSON.stringify({
            error: "type must be master or worker",
          }),
        );

        return;
      }

      const workspace = await createWorkspace(
        body.name,
        body.type,
        body.ownerId,
      );

      response.writeHead(201, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(JSON.stringify(workspace));

      return;
    } catch {
      response.writeHead(400, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          error: "Invalid JSON",
        }),
      );

      return;
    }
  }

  if (url?.startsWith("/api/v1/users/") && request.method === "GET") {
    const userId = url.split("/").pop();

    if (!userId) {
      response.writeHead(400, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          error: "User ID is required",
        }),
      );

      return;
    }

    const user = await getUserById(userId);

    if (!user) {
      response.writeHead(404, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          error: "User not found",
        }),
      );

      return;
    }

    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
    });

    response.end(JSON.stringify(user));

    return;
  }

  if (url === "/api/v1/users" && request.method === "GET") {
    const users = await getUsers();

    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
    });

    response.end(JSON.stringify(users));

    return;
  }

  if (url === "/api/v1/users" && request.method === "POST") {
    try {
      const body = (await readJsonBody(request)) as {
        name?: string;
        role?: "owner" | "admin" | "operator";
      };

      if (!body.name || !body.role) {
        response.writeHead(400, {
          "Content-Type": "application/json; charset=utf-8",
        });

        response.end(
          JSON.stringify({
            error: "name and role are required",
          }),
        );

        return;
      }

      if (
        body.role !== "owner" &&
        body.role !== "admin" &&
        body.role !== "operator"
      ) {
        response.writeHead(400, {
          "Content-Type": "application/json; charset=utf-8",
        });

        response.end(
          JSON.stringify({
            error: "role must be owner, admin or operator",
          }),
        );

        return;
      }

      const user = await createUser(body.name, body.role);

      response.writeHead(201, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(JSON.stringify(user));

      return;
    } catch {
      response.writeHead(400, {
        "Content-Type": "application/json; charset=utf-8",
      });

      response.end(
        JSON.stringify({
          error: "Invalid JSON",
        }),
      );

      return;
    }
  }

  if (url === "/api/v1") {
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
    });

    response.end(
      JSON.stringify({
        service: "MOMENTUM Core API",
        api: API_VERSION,
        status: "ok",
      }),
    );

    return;
  }

  response.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
  });

  response.end(
    JSON.stringify({
      service: "MOMENTUM Core API",
      status: "ok",
      version: "0.1.0",
    }),
  );
});

server.listen(PORT, () => {
  console.log(`MOMENTUM Core API running on http://localhost:${PORT}`);
});