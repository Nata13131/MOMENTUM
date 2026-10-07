import { createServer } from "node:http";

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