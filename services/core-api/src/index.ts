import { createServer } from "node:http";

const PORT = 3000;

const server = createServer((_request, response) => {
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