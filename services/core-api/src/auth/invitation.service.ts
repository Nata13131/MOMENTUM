import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import { db } from "../db/database.js";
import { createUser } from "../user/user.service.js";
import type { UserRole } from "../user/user.types.js";

const INVITATION_DURATION_MS = 30 * 60 * 1000;

export interface CreatedInvitation {
  userId: string;
  code: string;
  expiresAt: string;
}

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export async function createUserInvitation(
  name: string,
  role: UserRole,
  createdBy: string,
): Promise<CreatedInvitation> {
  const client: PoolClient = await db.connect();

  try {
    await client.query("BEGIN");

    const user = await createUser(name, role, false, client);
    const code = randomBytes(32).toString("base64url");
    const codeHash = hashCode(code);
    const expiresAt = new Date(
      Date.now() + INVITATION_DURATION_MS,
    );

    await client.query(
      `
        INSERT INTO user_invitations (
          id,
          user_id,
          code_hash,
          expires_at,
          created_by
        )
        VALUES ($1, $2, $3, $4, $5)
      `,
      [randomUUID(), user.id, codeHash, expiresAt, createdBy],
    );

    await client.query("COMMIT");

    return {
      userId: user.id,
      code,
      expiresAt: expiresAt.toISOString(),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
