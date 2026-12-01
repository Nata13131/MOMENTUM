import { createHash } from "node:crypto";

import { db } from "../db/database.js";
import { setPassword } from "./password.service.js";

interface InvitationRecord {
  userId: string;
  organizationId: string | null;
  organizationRole: "admin" | "operator" | null;
}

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
        SELECT
          user_id AS "userId",
          organization_id AS "organizationId",
          organization_role AS "organizationRole"
        FROM user_invitations
        WHERE code_hash = $1
          AND used_at IS NULL
          AND expires_at > NOW()
        FOR UPDATE
      `,
      [codeHash],
    );

    const invitation = invitationResult.rows[0] as
      | InvitationRecord
      | undefined;

    if (!invitation) {
      await client.query("ROLLBACK");
      return false;
    }

    if (
      (invitation.organizationId === null) !==
      (invitation.organizationRole === null)
    ) {
      await client.query("ROLLBACK");
      return false;
    }

    if (
      invitation.organizationRole !== null &&
      invitation.organizationRole !== "admin" &&
      invitation.organizationRole !== "operator"
    ) {
      await client.query("ROLLBACK");
      return false;
    }

    if (invitation.organizationId !== null) {
      const membershipResult = await client.query(
        `
          SELECT active
          FROM organization_members
          WHERE organization_id = $1
            AND user_id = $2
            AND role = $3
          FOR UPDATE
        `,
        [
          invitation.organizationId,
          invitation.userId,
          invitation.organizationRole,
        ],
      );

      if (membershipResult.rowCount !== 1) {
        await client.query("ROLLBACK");
        return false;
      }

      const organizationResult = await client.query(
        `
          SELECT id
          FROM organizations
          WHERE id = $1
            AND active = TRUE
          FOR UPDATE
        `,
        [invitation.organizationId],
      );

      if (organizationResult.rowCount !== 1) {
        await client.query("ROLLBACK");
        return false;
      }

      if (invitation.organizationRole === "admin") {
        const otherAdminResult = await client.query(
          `
            SELECT 1
            FROM organization_members
            WHERE organization_id = $1
              AND role = 'admin'
              AND active = TRUE
              AND user_id <> $2
          `,
          [invitation.organizationId, invitation.userId],
        );

        if (otherAdminResult.rowCount !== 0) {
          await client.query("ROLLBACK");
          return false;
        }
      }
    }

    await setPassword(invitation.userId, password, client);

    const updateUserResult = await client.query(
      `
        UPDATE users
        SET active = TRUE
        WHERE id = $1
          AND active = FALSE
      `,
      [invitation.userId],
    );

    if (updateUserResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }

    if (invitation.organizationId !== null) {
      const updateMembershipResult = await client.query(
        `
          UPDATE organization_members
          SET active = TRUE
          WHERE organization_id = $1
            AND user_id = $2
            AND role = $3
            AND active = FALSE
        `,
        [
          invitation.organizationId,
          invitation.userId,
          invitation.organizationRole,
        ],
      );

      if (updateMembershipResult.rowCount !== 1) {
        await client.query("ROLLBACK");
        return false;
      }
    }

    const updateInvitationResult = await client.query(
      `
        UPDATE user_invitations
        SET used_at = NOW()
        WHERE code_hash = $1
          AND used_at IS NULL
      `,
      [codeHash],
    );

    if (updateInvitationResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }

    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}