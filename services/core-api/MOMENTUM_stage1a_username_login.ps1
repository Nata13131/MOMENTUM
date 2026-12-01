$ErrorActionPreference = 'Stop'
$root = 'C:\MOMENTUM\services\core-api'
$backup = 'C:\MOMENTUM_BACKUPS\username_owner_auth_20261125_123746'
$relativeFiles = @('src\user\user.types.ts', 'src\user\user.service.ts', 'src\auth\auth.login.ts')

foreach ($relative in $relativeFiles) {
    $current = Join-Path $root $relative
    $saved = Join-Path $backup (Split-Path $relative -Leaf)
    if (-not (Test-Path $current) -or -not (Test-Path $saved)) { throw "Missing file: $relative" }
    $currentHash = (Get-FileHash $current -Algorithm SHA256).Hash
    $savedHash = (Get-FileHash $saved -Algorithm SHA256).Hash
    if ($currentHash -ne $savedHash) { throw "Safety stop: $relative changed since backup" }
}

$files = @{}
$files['src\user\user.types.ts'] = @'
export type UserRole = "owner" | "admin" | "operator";

export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}
'@
$files['src\user\user.service.ts'] = @'
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import { db } from "../db/database.js";
import type { User, UserRole } from "./user.types.js";

function normalizeUsername(username: string): string {
  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalized)) {
    throw new Error("Username must be 3 to 32 characters and use lowercase letters, numbers, dot, underscore or hyphen");
  }
  return normalized;
}

function generateUsername(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 14)
    .replace(/_+$/g, "");
  const prefix = base || "user";
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

export async function createUser(
  name: string,
  role: UserRole,
  active = true,
  client?: PoolClient,
  username?: string,
): Promise<User> {
  const id = randomUUID();
  const queryable = client ?? db;
  const normalizedUsername =
    username === undefined ? generateUsername(name) : normalizeUsername(username);

  const existing = await queryable.query(
    "SELECT 1 FROM users WHERE lower(username) = lower($1) LIMIT 1",
    [normalizedUsername],
  );
  if (existing.rowCount) {
    throw new Error("Username already exists");
  }

  const result = await queryable.query(
    `
      INSERT INTO users (
        id,
        username,
        name,
        role,
        active
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING
        id,
        username,
        name,
        role,
        active,
        created_at AS "createdAt"
    `,
    [id, normalizedUsername, name, role, active],
  );

  return result.rows[0] as User;
}

export async function getUsers(): Promise<User[]> {
  const result = await db.query(
    `
      SELECT
        id,
        username,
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
        username,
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

export async function getUserByLogin(
  login: string,
): Promise<User | undefined> {
  const normalizedLogin = login.trim();
  const result = await db.query(
    `
      SELECT
        id,
        username,
        name,
        role,
        active,
        created_at AS "createdAt"
      FROM users
      WHERE lower(id::text) = lower($1)
         OR lower(username) = lower($1)
      LIMIT 1
    `,
    [normalizedLogin],
  );

  return result.rows[0] as User | undefined;
}

export async function getUserByIdForOrganizationAdmin(
  id: string,
  requesterId: string,
): Promise<User | undefined> {
  const result = await db.query(
    `
      SELECT DISTINCT
        target.id,
        target.username,
        target.name,
        target.role,
        target.active,
        target.created_at AS "createdAt"
      FROM users target
      INNER JOIN organization_members target_members
        ON target_members.user_id = target.id
      INNER JOIN organizations o
        ON o.id = target_members.organization_id
       AND o.active = TRUE
      INNER JOIN organization_members requester_members
        ON requester_members.organization_id = o.id
       AND requester_members.user_id = $2
       AND requester_members.role = 'admin'
       AND requester_members.active = TRUE
      WHERE target.id = $1
    `,
    [id, requesterId],
  );

  return result.rows[0] as User | undefined;
}
'@
$files['src\auth\auth.login.ts'] = @'
import { getUserByLogin } from "../user/user.service.js";
import { createSession } from "./auth.service.js";
import { verifyPassword } from "./password.service.js";

export async function login(
  userIdOrUsername: string,
  password: string,
): Promise<string | undefined> {
  const user = await getUserByLogin(userIdOrUsername);

  if (!user || !user.active) {
    return undefined;
  }

  const passwordIsValid = await verifyPassword(user.id, password);

  if (!passwordIsValid) {
    return undefined;
  }

  return createSession(user.id, user.role);
}
'@

foreach ($relative in $files.Keys) {
    $destination = Join-Path $root $relative
    [System.IO.File]::WriteAllText($destination, $files[$relative].TrimStart([char[]]@(13, 10)), [System.Text.UTF8Encoding]::new($false))
    Write-Host "UPDATED: $relative"
}
Write-Host 'STAGE 1A COMPLETE: user types, user service, login service'
