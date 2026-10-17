import type { UserRole } from "../user/user.types.js";

export function canManageDeviceStatus(role: UserRole): boolean {
  return role === "owner";
}