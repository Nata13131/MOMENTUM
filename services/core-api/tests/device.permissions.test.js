import test from "node:test";
import assert from "node:assert/strict";
import { canManageDeviceStatus } from "../dist/device/device.permissions.js";

test("only owners can manage device status", () => {
  assert.equal(canManageDeviceStatus("owner"), true);
  assert.equal(canManageDeviceStatus("admin"), false);
  assert.equal(canManageDeviceStatus("operator"), false);
});