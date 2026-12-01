import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import type { PoolClient } from "pg";

import { db } from "../db/database.js";

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

export async function setPassword(
  userId: string,
  password: string,
  client?: PoolClient,
): Promise<void> {
  if (password.length < 12) {
    throw new Error("Password must be at least 12 characters");
  }

  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;
  const passwordHash = `scrypt$${salt}$${derivedKey.toString("hex")}`;

  const savePasswordAndRevokeSessions = async (queryable: PoolClient) => {
    await queryable.query(
      `INSERT INTO user_credentials (user_id, password_hash, password_updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET password_hash = EXCLUDED.password_hash,
                     password_updated_at = NOW()`,
      [userId, passwordHash],
    );
    await queryable.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
  };

  if (client) {
    await savePasswordAndRevokeSessions(client);
    return;
  }

  const transaction = await db.connect();
  try {
    await transaction.query("BEGIN");
    await savePasswordAndRevokeSessions(transaction);
    await transaction.query("COMMIT");
  } catch (error) {
    await transaction.query("ROLLBACK");
    throw error;
  } finally {
    transaction.release();
  }
}

export async function verifyPassword(
  userId: string,
  password: string,
): Promise<boolean> {
  const result = await db.query(
    `SELECT password_hash
     FROM user_credentials
     WHERE user_id = $1`,
    [userId],
  );

  const storedHash = result.rows[0]?.password_hash;

  if (typeof storedHash !== "string") {
    return false;
  }

  const parts = storedHash.split("$");

  if (
    parts.length !== 3 ||
    parts[0] !== "scrypt" ||
    !/^[0-9a-f]{32}$/i.test(parts[1] ?? "") ||
    !/^[0-9a-f]{128}$/i.test(parts[2] ?? "")
  ) {
    return false;
  }

  const salt = parts[1]!;
  const expected = Buffer.from(parts[2]!, "hex");
  const actual = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;

  return timingSafeEqual(expected, actual);
}
