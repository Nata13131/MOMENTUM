import { randomUUID } from "node:crypto";

import { db } from "../db/database.js";
import type { Workspace, WorkspaceType } from "./workspace.types.js";

export async function createWorkspace(
  name: string,
  type: WorkspaceType,
  ownerId: string,
  organizationId: string,
  requesterId: string,
): Promise<Workspace> {
  const id = randomUUID();

  const result = await db.query(
    `
      INSERT INTO workspaces (
        id,
        name,
        type,
        organization_id,
        owner_id,
        active
      )
      SELECT $1, $2, $3, o.id, $5, TRUE
      FROM organizations o
      WHERE o.id = $4
        AND o.active = TRUE
        AND EXISTS (
          SELECT 1
          FROM organization_members requester
          WHERE requester.organization_id = o.id
            AND requester.user_id = $6
            AND requester.role = 'admin'
            AND requester.active = TRUE
        )
        AND EXISTS (
          SELECT 1
          FROM organization_members member
          JOIN users u ON u.id = member.user_id
          WHERE member.organization_id = o.id
            AND member.user_id = $5
            AND member.active = TRUE
            AND u.active = TRUE
        )
      RETURNING
        id,
        name,
        type,
        organization_id AS "organizationId",
        owner_id AS "ownerId",
        active,
        created_at AS "createdAt"
    `,
    [id, name, type, organizationId, ownerId, requesterId],
  );

  if (!result.rows[0]) {
    throw new Error("Organization access denied or workspace owner is not an active member");
  }

  return result.rows[0] as Workspace;
}

export async function getWorkspaces(
  ownerId: string,
): Promise<Workspace[]> {
  const result = await db.query(
    `
      SELECT
        w.id,
        w.name,
        w.type,
        w.organization_id AS "organizationId",
        w.owner_id AS "ownerId",
        w.active,
        w.created_at AS "createdAt"
      FROM workspaces w
      INNER JOIN organizations o
        ON o.id = w.organization_id
       AND o.active = TRUE
      INNER JOIN organization_members m
        ON m.organization_id = w.organization_id
       AND m.user_id = $1
       AND m.active = TRUE
      WHERE w.owner_id = $1
      ORDER BY w.created_at ASC
    `,
    [ownerId],
  );

  return result.rows as Workspace[];
}

export async function getWorkspacesForOrganization(
  organizationId: string,
  requesterId: string,
): Promise<Workspace[]> {
  const result = await db.query(
    `
      SELECT
        w.id,
        w.name,
        w.type,
        w.organization_id AS "organizationId",
        w.owner_id AS "ownerId",
        w.active,
        w.created_at AS "createdAt"
      FROM workspaces w
      INNER JOIN organizations o
        ON o.id = w.organization_id
       AND o.active = TRUE
      INNER JOIN organization_members requester
        ON requester.organization_id = o.id
       AND requester.user_id = $2
       AND requester.active = TRUE
      WHERE w.organization_id = $1
        AND (
          requester.role = 'admin'
          OR w.owner_id = requester.user_id
        )
      ORDER BY w.created_at ASC
    `,
    [organizationId, requesterId],
  );

  return result.rows as Workspace[];
}

export async function getWorkspaceById(
  id: string,
  ownerId: string,
): Promise<Workspace | undefined> {
  const result = await db.query(
    `
      SELECT
        w.id,
        w.name,
        w.type,
        w.organization_id AS "organizationId",
        w.owner_id AS "ownerId",
        w.active,
        w.created_at AS "createdAt"
      FROM workspaces w
      INNER JOIN organizations o
        ON o.id = w.organization_id
       AND o.active = TRUE
      INNER JOIN organization_members m
        ON m.organization_id = w.organization_id
       AND m.user_id = $2
       AND m.active = TRUE
      WHERE w.id = $1
        AND w.owner_id = $2
    `,
    [id, ownerId],
  );

  return result.rows[0] as Workspace | undefined;
}

export async function deleteWorkspaceForOrganizationAdmin(
  id: string,
  requesterId: string,
): Promise<boolean> {
  const result = await db.query(
    `
      DELETE FROM workspaces w
      USING organizations o, organization_members requester
      WHERE w.id = $1
        AND o.id = w.organization_id
        AND o.active = TRUE
        AND requester.organization_id = o.id
        AND requester.user_id = $2
        AND requester.role = 'admin'
        AND requester.active = TRUE
      RETURNING w.id
    `,
    [id, requesterId],
  );

  return result.rowCount === 1;
}