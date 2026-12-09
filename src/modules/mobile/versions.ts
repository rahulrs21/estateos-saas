/**
 * Mobile app version policy, shared by the server (/api/mobile/config) and the app (through
 * packages/shared). Store builds stay installed for months, so the server can require an update
 * when an old build would no longer work with it.
 */

const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

export type AppVersion = readonly [major: number, minor: number, patch: number];

/** "1.4.2" → [1, 4, 2]; null for anything else (no pre-release or build suffixes). */
export function parseAppVersion(value: string): AppVersion | null {
  const match = VERSION.exec(value.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Negative when a is older than b, zero when equal, positive when newer. */
export function compareAppVersions(a: AppVersion, b: AppVersion): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export interface MobileVersionPolicy {
  /** Builds older than this must update before they can be used. */
  minSupportedVersion: string;
  /** The newest store build; older builds may suggest an update. */
  latestVersion: string;
}

export type UpdateRequirement = "none" | "recommended" | "required";

/** What the app should do. An unreadable version of its own is treated as needing an update. */
export function updateRequirement(installed: string, policy: MobileVersionPolicy): UpdateRequirement {
  const current = parseAppVersion(installed);
  const minimum = parseAppVersion(policy.minSupportedVersion);
  const latest = parseAppVersion(policy.latestVersion);
  if (!minimum || !latest) return "none";
  if (!current || compareAppVersions(current, minimum) < 0) return "required";
  return compareAppVersions(current, latest) < 0 ? "recommended" : "none";
}

export const DEFAULT_MOBILE_VERSION = "0.1.0";

/**
 * Reads MOBILE_MIN_SUPPORTED_VERSION and MOBILE_LATEST_VERSION (both optional, x.y.z).
 * A malformed value throws: guessing could lock every user out, or let a broken build through.
 */
export function mobileVersionPolicy(env: Record<string, string | undefined>): MobileVersionPolicy {
  const read = (name: string) => {
    const raw = env[name]?.trim();
    if (!raw) return DEFAULT_MOBILE_VERSION;
    if (!parseAppVersion(raw)) throw new Error(`${name} must be a version like 1.4.2.`);
    return raw;
  };
  const minSupportedVersion = read("MOBILE_MIN_SUPPORTED_VERSION");
  const latestVersion = read("MOBILE_LATEST_VERSION");
  if (compareAppVersions(parseAppVersion(latestVersion)!, parseAppVersion(minSupportedVersion)!) < 0) {
    throw new Error("MOBILE_LATEST_VERSION cannot be older than MOBILE_MIN_SUPPORTED_VERSION.");
  }
  return { minSupportedVersion, latestVersion };
}
