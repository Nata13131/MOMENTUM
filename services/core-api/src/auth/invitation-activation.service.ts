import { createHash } from "node:crypto";

import { db } from "../db/database.js";
import { setPassword } from "./password.service.js";

export async function activateInvitation(
  code: string,
  password: string,
): Promise<boolean> {
  if (
    typeof code !== "string" ||
    code.length < 20 ||
    code.length > 200 ||
    typeof password !== "string" ||
    password.length < 12
  ) {
    return false;
  }

  const codeHash = createHash("sha256")
    .update(code)
    .digest("hex");

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const invitationResult = await client.query(
      `
        SELECT user_id AS "userId"
        FROM user_invitations
        WHERE code_hash = $1
          AND used_at IS NULL
          AND expires_at > NOW()
        FOR UPDATE
      `,
      [codeHash],
    );

    const invitation = invitationResult.rows[0] as
      | { userId: string }
      | undefined;

    if (!invitation) {
      await client.query("ROLLBACK");
      return false;
    }

    await setPassword(invitation.userId, password, client);

    const updateResult = await client.query(
      `
        UPDATE users
        SET active = TRUE
        WHERE id = $1
          AND active = FALSE
      `,
      [invitation.userId],
    );

    if (updateResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }

    await client.query(
      `
        UPDATE user_invitations
        SET used_at = NOW()
        WHERE code_hash = $1
          AND used_at IS NULL
      `,
      [codeHash],
    );

    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}