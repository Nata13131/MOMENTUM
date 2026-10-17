import type { DeviceStatus } from "./device.types.js";

export function canChangeDeviceStatus(
  currentStatus: DeviceStatus,
  nextStatus: DeviceStatus,
): boolean {
  if (currentStatus === "revoked") {
    return false;
  }

  return nextStatus === "active" || nextStatus === "revoked";
}