import assert from "node:assert/strict";
import { test } from "node:test";
import { compareAppVersions, DEFAULT_MOBILE_VERSION, mobileVersionPolicy, parseAppVersion, updateRequirement } from "../src/modules/mobile/versions";

test("versions are plain x.y.z numbers", () => {
  assert.deepEqual(parseAppVersion("1.4.2"), [1, 4, 2]);
  assert.deepEqual(parseAppVersion(" 0.10.0 "), [0, 10, 0]);
  for (const value of ["", "1", "1.2", "1.2.3.4", "v1.2.3", "1.2.3-beta", "01.2.3", "1.2.x", "1234567.0.0"]) {
    assert.equal(parseAppVersion(value), null, value);
  }
});

test("versions compare numerically, not as text", () => {
  assert.ok(compareAppVersions([1, 10, 0], [1, 9, 9]) > 0);
  assert.ok(compareAppVersions([0, 9, 0], [1, 0, 0]) < 0);
  assert.equal(compareAppVersions([2, 0, 1], [2, 0, 1]), 0);
});

test("builds below the minimum must update; below the latest may update", () => {
  const policy = { minSupportedVersion: "1.2.0", latestVersion: "1.5.0" };
  assert.equal(updateRequirement("1.1.9", policy), "required");
  assert.equal(updateRequirement("1.2.0", policy), "recommended");
  assert.equal(updateRequirement("1.4.9", policy), "recommended");
  assert.equal(updateRequirement("1.5.0", policy), "none");
  assert.equal(updateRequirement("2.0.0", policy), "none");
  assert.equal(updateRequirement("not-a-version", policy), "required");
  // A broken server policy never locks people out.
  assert.equal(updateRequirement("1.0.0", { minSupportedVersion: "x", latestVersion: "1.5.0" }), "none");
});

test("the server policy defaults to the first release and reads the environment", () => {
  assert.deepEqual(mobileVersionPolicy({}), { minSupportedVersion: DEFAULT_MOBILE_VERSION, latestVersion: DEFAULT_MOBILE_VERSION });
  assert.deepEqual(mobileVersionPolicy({ MOBILE_MIN_SUPPORTED_VERSION: "1.0.0", MOBILE_LATEST_VERSION: "1.3.0" }), { minSupportedVersion: "1.0.0", latestVersion: "1.3.0" });
  assert.deepEqual(mobileVersionPolicy({ MOBILE_MIN_SUPPORTED_VERSION: " ", MOBILE_LATEST_VERSION: "0.2.0" }), { minSupportedVersion: DEFAULT_MOBILE_VERSION, latestVersion: "0.2.0" });
});

test("a malformed or contradictory server policy is refused rather than guessed", () => {
  assert.throws(() => mobileVersionPolicy({ MOBILE_MIN_SUPPORTED_VERSION: "1.0" }), /MOBILE_MIN_SUPPORTED_VERSION/);
  assert.throws(() => mobileVersionPolicy({ MOBILE_LATEST_VERSION: "latest" }), /MOBILE_LATEST_VERSION/);
  assert.throws(() => mobileVersionPolicy({ MOBILE_MIN_SUPPORTED_VERSION: "2.0.0", MOBILE_LATEST_VERSION: "1.9.0" }), /cannot be older/);
});
