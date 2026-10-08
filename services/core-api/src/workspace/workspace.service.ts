import { randomUUID } from "node:crypto";

import { db } from "../db/database.js";
import type { Workspace, WorkspaceType } from "./workspace.types.js";

export async function createWorkspace(
  name: string,
  type: WorkspaceType,
  ownerId: string,
): Promise<Workspace> {
  const id = randomUUID();

  const result = await db.query(
    `
      INSERT INTO workspaces (
        id,
        name,
        type,
        owner_id,
        active
      )
      VALUES ($1, $2, $3, $4, TRUE)
      RETURNING
        id,
        name,
        type,
        owner_id AS "ownerId",
        active,
        created_at AS "createdAt"
    `,
    [id, name, type, ownerId],
  );

  return result.rows[0] as Workspace;
}

export async function getWorkspaces(
  ownerId: string,
): Promise<Workspace[]> {
  const result = await db.query(
    `
      SELECT
        id,
        name,
        type,
        owner_id AS "ownerId",
        active,
        created_at AS "createdAt"
      FROM workspaces
      WHERE owner_id = $1
      ORDER BY created_at ASC
    `,
    [ownerId],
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
        id,
        name,
        type,
        owner_id AS "ownerId",
        active,
        created_at AS "createdAt"
      FROM workspaces
      WHERE id = $1
        AND owner_id = $2
    `,
    [id, ownerId],
  );

  return result.rows[0] as Workspace | undefined;
}