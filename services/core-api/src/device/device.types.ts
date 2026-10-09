export type DeviceStatus = "pending" | "active" | "revoked";

export interface Device {
  id: string;
  name: string;
  userId: string;
  workspaceId: string;
  status: DeviceStatus;
  createdAt: string;
  lastSeenAt: string | null;
}