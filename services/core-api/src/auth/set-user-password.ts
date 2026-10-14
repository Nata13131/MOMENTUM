import { stdin } from "node:process";
import { db } from "../db/database.js";
import { getUserById } from "../user/user.service.js";
import { setPassword } from "./password.service.js";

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

    stdin.on("data", onData);
    stdin.once("error", reject);
    stdin.resume();
  });
}

async function main(): Promise<void> {
  try {
    const userId = await readLine("Operator user ID: ");
    const user = await getUserById(userId.trim());

    if (!user || user.role !== "operator" || !user.active) {
      throw new Error("Active operator not found");
    }

    const password = await readLine("New password (minimum 12 characters): ");
    const confirmation = await readLine("Repeat password: ");

    if (password.length < 12) {
      throw new Error("Password must be at least 12 characters");
    }

    if (password !== confirmation) {
      throw new Error("Passwords do not match");
    }

    await setPassword(user.id, password);
    console.log("Operator password saved successfully");
  } finally {
    stdin.pause();
    await db.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Setup failed");
  process.exitCode = 1;
});