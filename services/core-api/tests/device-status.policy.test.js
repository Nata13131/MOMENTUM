import test from "node:test";
import assert from "node:assert/strict";
import { canChangeDeviceStatus } from "../dist/device/device-status.policy.js";

test("revoked device cannot be activated again", () => {
  assert.equal(canChangeDeviceStatus("revoked", "active"), false);
});

test("pending device can be activated", () => {
  assert.equal(canChangeDeviceStatus("pending", "active"), true);
});

test("active device can be revoked", () => {
  assert.equal(canChangeDeviceStatus("active", "revoked"), true);
});