/*
 * The app lock's rules, kept pure for tests. The lock belongs to the person who turned it on
 * (their Firebase user ID), so another person signing in on the same phone starts without it.
 */

/** Away this long (in the background) and EstateOS asks again when it comes back. */
export const LOCK_AFTER_MS = 60_000;

export interface LockSettings {
  /** The user who turned the lock on, or null when it is off. */
  appLockUid: string | null;
}

export const DEFAULT_LOCK_SETTINGS: LockSettings = { appLockUid: null };

/** Reads stored settings, falling back to "off" for anything unexpected. */
export function parseLockSettings(text: string | null): LockSettings {
  if (!text) return DEFAULT_LOCK_SETTINGS;
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === "object" && value !== null && "appLockUid" in value && typeof value.appLockUid === "string" && value.appLockUid) {
      return { appLockUid: value.appLockUid };
    }
  } catch {
    // corrupt file: off
  }
  return DEFAULT_LOCK_SETTINGS;
}

/** Whether the lock applies to the signed-in person. */
export function lockEnabledFor(settings: LockSettings, uid: string) {
  return settings.appLockUid === uid;
}

/** Locked when the app opens on a restored sign-in (a password typed just now is proof enough). */
export function lockedAtStart(enabled: boolean, restored: boolean) {
  return enabled && restored;
}

/** Locked again after coming back from more than a minute in the background. */
export function lockOnReturn(enabled: boolean, hiddenAt: number | null, now: number) {
  return enabled && hiddenAt !== null && now - hiddenAt >= LOCK_AFTER_MS;
}

export type UnlockOutcome = "unlocked" | "cancelled" | { message: string };

/** What a failed attempt means for the person (expo-local-authentication error codes). */
export function unlockFailure(error: string): UnlockOutcome {
  switch (error) {
    case "user_cancel":
    case "system_cancel":
    case "app_cancel":
      return "cancelled";
    case "lockout":
      return { message: "Too many attempts. Try again in a moment, or use your phone's passcode." };
    case "not_enrolled":
    case "passcode_not_set":
    case "not_available":
      return { message: "This phone no longer has a screen lock, so EstateOS cannot check it's you. Sign out, or set a screen lock and try again." };
    default:
      return { message: "That did not work. Try again." };
  }
}
