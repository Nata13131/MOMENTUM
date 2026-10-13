import { randomUUID } from "node:crypto";

import { db } from "../db/database.js";
import type { UserRole } from "../user/user.types.js";
import type { AuthSession } from "./auth.types.js";

const SESSION_DURATION_MS = 1000 * 60 * 60 * 24;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function createSession(
  userId: string,
  role: UserRole,
): Promise<string> {
  const token = randomUUID();

  const now = Date.now();
  const createdAt = new Date(now);
  const expiresAt = new Date(now + SESSION_DURATION_MS);

  await db.query(
    `
      INSERT INTO sessions (
        token,
        user_id,
        role,
        created_at,
        expires_at
      )
      VALUES ($1, $2, $3, $4, $5)
    `,
    [token, userId, role, createdAt, expiresAt],
  );

  return token;
}

export async function getSession(
  token: string,
): Promise<AuthSession | undefined> {
  if (typeof token !== "string" || !UUID_PATTERN.test(token)) {
    return undefined;
  }

  const result = await db.query(
    `
      SELECT
        s.user_id AS "userId",
        u.role,
        s.created_at AS "createdAt",
        s.expires_at AS "expiresAt"
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token = $1
        AND s.expires_at > NOW()
        AND u.active = TRUE
    `,
    [token],
  );

  return result.rows[0] as AuthSession | undefined;
}

export async function deleteSession(token: string): Promise<void> {
  if (typeof token !== "string" || !UUID_PATTERN.test(token)) {
    return;
  }

  await db.query(
    `
      DELETE FROM sessions
      WHERE token = $1
    `,
    [token],
  );
}
