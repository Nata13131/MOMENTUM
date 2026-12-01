import { randomUUID } from "node:crypto";

import { db } from "../db/database.js";
import type {
  Organization,
  OrganizationMember,
  OrganizationRole,
} from "./organization.types.js";

export async function createOrganization(
  name: string,
): Promise<Organization> {
  const normalizedName = name.trim();

  if (!normalizedName || normalizedName.length > 255) {
    throw new Error("Organization name must be between 1 and 255 characters");
  }

  const result = await db.query(
    `
      INSERT INTO organizations (id, name)
      VALUES ($1, $2)
      RETURNING
        id,
        name,
        active,
        created_at AS "createdAt"
    `,
    [randomUUID(), normalizedName],
  );

  return result.rows[0] as Organization;
}

export async function getOrganizationForMember(
  organizationId: string,
  userId: string,
): Promise<Organization | undefined> {
  const result = await db.query(
    `
      SELECT
        o.id,
        o.name,
        o.active,
        o.created_at AS "createdAt"
      FROM organizations o
      INNER JOIN organization_members m
        ON m.organization_id = o.id
      WHERE o.id = $1
        AND m.user_id = $2
        AND o.active = TRUE
        AND m.active = TRUE
    `,
    [organizationId, userId],
  );

  return result.rows[0] as Organization | undefined;
}

export async function getOrganizationMembers(
  organizationId: string,
  requesterId: string,
): Promise<OrganizationMember[]> {
  const access = await db.query(
    `
      SELECT 1
      FROM organization_members m
      JOIN organizations o ON o.id = m.organization_id
      WHERE m.organization_id = $1
        AND m.user_id = $2
        AND m.role = 'admin'
        AND m.active = TRUE
        AND o.active = TRUE
    `,
    [organizationId, requesterId],
  );
  if (access.rowCount === 0) {
    throw new Error("Organization access denied");
  }

  const result = await db.query(
    `
      SELECT
        m.organization_id AS "organizationId",
        m.user_id AS "userId",
        u.name,
        m.role,
        m.active,
        m.created_at AS "createdAt"
      FROM organization_members m
      JOIN users u ON u.id = m.user_id
      WHERE m.organization_id = $1
      ORDER BY m.created_at ASC
    `,
    [organizationId],
  );

  return result.rows as OrganizationMember[];
}

export async function addOrganizationMember(
  organizationId: string,
  userId: string,
  role: OrganizationRole,
  requesterId: string,
): Promise<OrganizationMember> {
  if (role !== "admin" && role !== "operator") {
    throw new Error("Invalid organization role");
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const access = await client.query(
      `
        SELECT id
        FROM organizations
        WHERE id = $1
          AND active = TRUE
        FOR UPDATE
      `,
      [organizationId],
    );

    if (access.rowCount === 0) {
      throw new Error("Organization not found");
    }

    const requester = await client.query(
      `
        SELECT 1
        FROM organization_members
        WHERE organization_id = $1
          AND user_id = $2
          AND role = 'admin'
          AND active = TRUE
        FOR UPDATE
      `,
      [organizationId, requesterId],
    );

    if (requester.rowCount === 0) {
      throw new Error("Organization access denied");
    }

    if (role === "admin") {
      const existingAdmin = await client.query(
        `
          SELECT 1
          FROM organization_members
          WHERE organization_id = $1
            AND role = 'admin'
            AND active = TRUE
        `,
        [organizationId],
      );

      if (existingAdmin.rowCount !== 0) {
        throw new Error("Organization already has an active admin");
      }
    }

    const member = await client.query(
      `
        INSERT INTO organization_members (
          organization_id,
          user_id,
          role
        )
        SELECT $1, u.id, $3
        FROM users u
        WHERE u.id = $2
          AND u.active = TRUE
        RETURNING
          organization_id AS "organizationId",
          user_id AS "userId",
          role,
          active,
          created_at AS "createdAt"
      `,
      [organizationId, userId, role],
    );

    if (member.rowCount === 0) {
      throw new Error("User not found or inactive");
    }

    await client.query("COMMIT");

    return member.rows[0] as OrganizationMember;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function createOrganizationWithFirstAdmin(
  name: string,
  firstAdminId: string,
  requesterId: string,
): Promise<{ organization: Organization; firstAdmin: OrganizationMember }> {
  if (requesterId !== "0b58bc56-ad5b-485c-ac92-5ae3b6a6f94f") {
    throw new Error("Platform Owner access required");
  }

  const normalizedName = name.trim();
  if (!normalizedName || normalizedName.length > 255) {
    throw new Error("Organization name must be between 1 and 255 characters");
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const owner = await client.query(
      `SELECT id FROM users WHERE id = $1 AND role = 'owner' AND active = TRUE FOR UPDATE`,
      [requesterId],
    );

    if (owner.rowCount !== 1) {
      throw new Error("Platform Owner access required");
    }

    const user = await client.query(
      `SELECT id FROM users WHERE id = $1 AND active = TRUE FOR UPDATE`,
      [firstAdminId],
    );

    if (user.rowCount !== 1) {
      throw new Error("First admin not found or inactive");
    }

    const organizationResult = await client.query(
      `INSERT INTO organizations (id, name)
       VALUES ($1, $2)
       RETURNING id, name, active, created_at AS "createdAt"`,
      [randomUUID(), normalizedName],
    );

    const organization = organizationResult.rows[0] as Organization;

    const memberResult = await client.query(
      `INSERT INTO organization_members (organization_id, user_id, role)
       VALUES ($1, $2, 'admin')
       RETURNING organization_id AS "organizationId",
                 user_id AS "userId", role, active,
                 created_at AS "createdAt"`,
      [organization.id, firstAdminId],
    );

    await client.query("COMMIT");

    return {
      organization,
      firstAdmin: memberResult.rows[0] as OrganizationMember,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function getOrganizationsForMember(
  userId: string,
): Promise<Organization[]> {
  const result = await db.query(
    `
      SELECT
        o.id,
        o.name,
        o.active,
        o.created_at AS "createdAt"
      FROM organizations o
      INNER JOIN organization_members m
        ON m.organization_id = o.id
      WHERE m.user_id = $1
        AND m.active = TRUE
        AND o.active = TRUE
      ORDER BY o.created_at ASC
    `,
    [userId],
  );

  return result.rows as Organization[];
}