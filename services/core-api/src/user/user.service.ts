import { randomUUID } from "node:crypto";

import { db } from "../db/database.js";
import type { User, UserRole } from "./user.types.js";

export async function createUser(
  name: string,
  role: UserRole,
  active = true,
): Promise<User> {
  const id = randomUUID();

  const result = await db.query(
    `
      INSERT INTO users (
        id,
        name,
        role,
        active
      )
      VALUES ($1, $2, $3, $4)
      RETURNING
        id,
        name,
        role,
        active,
        created_at AS "createdAt"
    `,
    [id, name, role, active],
  );

  return result.rows[0] as User;
}

export async function getUsers(): Promise<User[]> {
  const result = await db.query(
    `
      SELECT
        id,
        name,
        role,
        active,
        created_at AS "createdAt"
      FROM users
      ORDER BY created_at ASC
    `,
  );

  return result.rows as User[];
}

export async function getUserById(
  id: string,
): Promise<User | undefined> {
  const result = await db.query(
    `
      SELECT
        id,
        name,
        role,
        active,
        created_at AS "createdAt"
      FROM users
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] as User | undefined;
}