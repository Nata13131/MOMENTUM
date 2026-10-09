import { stdin } from "node:process";
import { db } from "../db/database.js";
import { setPassword } from "./password.service.js";

const OWNER_ID = "0b58bc56-ad5b-485c-ac92-5ae3b6a6f94f";

async function readLine(prompt: string): Promise<string> {
  process.stdout.write(prompt);

  return new Promise((resolve, reject) => {
    let value = "";

    const onData = (chunk: Buffer | string) => {
      value += chunk.toString();
      const newlineIndex = value.indexOf("\n");

      if (newlineIndex !== -1) {
        stdin.off("data", onData);
        resolve(value.slice(0, newlineIndex).replace(/\r$/, ""));
      }
    };

    const onError = (error: Error) => {
      stdin.off("data", onData);
      reject(error);
    };

    stdin.on("data", onData);
    stdin.once("error", onError);
    stdin.resume();
  });
}

async function main(): Promise<void> {
  try {
    const result = await db.query(
      "SELECT id, role, active FROM users WHERE id = $1",
      [OWNER_ID],
    );

    const owner = result.rows[0] as
      | { id: string; role: string; active: boolean }
      | undefined;

    if (!owner || owner.role !== "owner" || !owner.active) {
      throw new Error("Active owner not found");
    }

    const password = await readLine("New owner password: ");
    const confirmation = await readLine("Repeat password: ");

    if (password.length < 12) {
      throw new Error("Password must be at least 12 characters");
    }

    if (password !== confirmation) {
      throw new Error("Passwords do not match");
    }

    await setPassword(owner.id, password);
    console.log("Owner password saved successfully");
  } finally {
    stdin.pause();
    await db.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Setup failed");
  process.exitCode = 1;
});
