import { createServer } from "node:http";
import { createWorkspace } from "./workspace/workspace.service.js";
const PORT = 3000;
const API_VERSION = "v1";

const server = createServer((request, response) => {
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
  if (url === "/api/v1/workspaces/test") {
  const workspace = createWorkspace(
    "Test Workspace",
    "worker",
    "system",
  );

  response.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
  });

  response.end(JSON.stringify(workspace));

  return;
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