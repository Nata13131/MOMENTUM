import { randomUUID } from "node:crypto";
import { db } from "../db/database.js";
import type { Device, DeviceStatus } from "./device.types.js";

interface DeviceRow {
  id: string;
  name: string;
  user_id: string;
  workspace_id: string;
  status: DeviceStatus;
  created_at: Date;
  last_seen_at: Date | null;
}

function toDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    name: row.name,
    userId: row.user_id,
    workspaceId: row.workspace_id,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    lastSeenAt: row.last_seen_at?.toISOString() ?? null,
  };
}

export async function registerDevice(
  name: string,
  userId: string,
  workspaceId: string,
): Promise<Device> {
  const id = randomUUID();

  const result = await db.query<DeviceRow>(
    `INSERT INTO devices (id, name, user_id, workspace_id, status)
     SELECT $1, $2, $3, w.id, 'pending'
     FROM workspaces w
     JOIN organizations o
       ON o.id = w.organization_id
      AND o.active = TRUE
     JOIN organization_members m
       ON m.organization_id = w.organization_id
      AND m.user_id = $3
      AND m.active = TRUE
     WHERE w.id = $4
       AND w.owner_id = $3
       AND w.organization_id IS NOT NULL
       AND w.active = TRUE
       AND w.type = 'worker'
     RETURNING id, name, user_id, workspace_id, status, created_at, last_seen_at`,
    [id, name, userId, workspaceId],
  );

  if (!result.rows[0]) {
    throw new Error("Workspace not found or access denied");
  }

  return toDevice(result.rows[0]);
}

export async function getDevicesForUser(
  userId: string,
): Promise<Device[]> {
  const result = await db.query<DeviceRow>(
    `SELECT d.id, d.name, d.user_id, d.workspace_id,
            d.status, d.created_at, d.last_seen_at
     FROM devices d
     JOIN workspaces w ON w.id = d.workspace_id
     JOIN organizations o
       ON o.id = w.organization_id
      AND o.active = TRUE
     JOIN organization_members m
       ON m.organization_id = w.organization_id
      AND m.user_id = $1
      AND m.active = TRUE
     WHERE d.user_id = $1
     ORDER BY d.created_at DESC`,
    [userId],
  );

  return result.rows.map(toDevice);
}

export async function getDeviceForUser(
  deviceId: string,
  userId: string,
): Promise<Device | null> {
  const result = await db.query<DeviceRow>(
    `SELECT d.id, d.name, d.user_id, d.workspace_id,
            d.status, d.created_at, d.last_seen_at
     FROM devices d
     JOIN workspaces w ON w.id = d.workspace_id
     JOIN organizations o
       ON o.id = w.organization_id
      AND o.active = TRUE
     JOIN organization_members m
       ON m.organization_id = w.organization_id
      AND m.user_id = $2
      AND m.active = TRUE
     WHERE d.id = $1 AND d.user_id = $2`,
    [deviceId, userId],
  );

  return result.rows[0] ? toDevice(result.rows[0]) : null;
}

export async function updateDeviceStatus(
  deviceId: string,
  ownerId: string,
  status: DeviceStatus,
): Promise<Device | null> {
  if (status !== "active" && status !== "revoked") {
    return null;
  }

  const result = await db.query<DeviceRow>(
    `UPDATE devices d
     SET status = $3
     FROM workspaces w
     JOIN organizations o
       ON o.id = w.organization_id
      AND o.active = TRUE
     JOIN organization_members m
       ON m.organization_id = w.organization_id
      AND m.user_id = $2
      AND m.active = TRUE
     WHERE d.id = $1
       AND d.workspace_id = w.id
       AND w.owner_id = $2
       AND w.organization_id IS NOT NULL
       AND d.status <> 'revoked'
     RETURNING d.id, d.name, d.user_id, d.workspace_id, d.status,
               d.created_at, d.last_seen_at`,
    [deviceId, ownerId, status],
  );

  return result.rows[0] ? toDevice(result.rows[0]) : null;
}