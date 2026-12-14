import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { AppState, Pressable, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppLockProvider, useAppLock } from "./app-lock";
import { LOCK_AFTER_MS, lockedAtStart, lockEnabledFor, lockOnReturn, parseLockSettings, unlockFailure } from "./lock-rules";

const mockAuthenticate = jest.fn();
const mockSignOut = jest.fn();
const mockFiles = new Map<string, string>();

jest.mock("expo-local-authentication", () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
  getEnrolledLevelAsync: async () => 3,
  supportedAuthenticationTypesAsync: async () => [1],
  authenticateAsync: (...args: unknown[]) => mockAuthenticate(...args),
}));
jest.mock("expo-file-system", () => ({
  Paths: { document: "doc" },
  File: class {
    mockName: string;
    constructor(...parts: string[]) { this.mockName = parts[parts.length - 1] ?? ""; }
    get exists() { return mockFiles.has(this.mockName); }
    textSync() { return mockFiles.get(this.mockName) ?? ""; }
    async write(text: string) { mockFiles.set(this.mockName, text); }
  },
}));
jest.mock("@/auth/session", () => ({ useSession: () => ({ signOut: mockSignOut }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const UID = "user-1";

function Toggle() {
  const lock = useAppLock();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <Text>{lock.enabled ? "Lock on" : "Lock off"}</Text>
      {lock.method ? <Text>{`Method: ${lock.method}`}</Text> : null}
      {message ? <Text>{message}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Toggle" onPress={async () => setMessage(await lock.setEnabled(!lock.enabled))} />
    </>
  );
}

function app(restored: boolean) {
  return <SafeAreaProvider initialMetrics={metrics}><AppLockProvider uid={UID} restored={restored}><Toggle /></AppLockProvider></SafeAreaProvider>;
}

describe("app lock rules", () => {
  it("stores the lock for the person who turned it on, and treats anything odd as off", () => {
    expect(parseLockSettings(JSON.stringify({ appLockUid: UID }))).toEqual({ appLockUid: UID });
    for (const text of [null, "", "not json", "{}", JSON.stringify({ appLockUid: 4 }), JSON.stringify({ appLockUid: "" })]) {
      expect(parseLockSettings(text)).toEqual({ appLockUid: null });
    }
    expect(lockEnabledFor({ appLockUid: UID }, UID)).toBe(true);
    expect(lockEnabledFor({ appLockUid: UID }, "someone-else")).toBe(false);
  });

  it("locks a restored sign-in at start and after a minute in the background, never a password typed just now", () => {
    expect(lockedAtStart(true, true)).toBe(true);
    expect(lockedAtStart(true, false)).toBe(false);
    expect(lockedAtStart(false, true)).toBe(false);
    expect(lockOnReturn(true, 1_000, 1_000 + LOCK_AFTER_MS)).toBe(true);
    expect(lockOnReturn(true, 1_000, 1_000 + LOCK_AFTER_MS - 1)).toBe(false);
    expect(lockOnReturn(true, null, 99_999_999)).toBe(false);
    expect(lockOnReturn(false, 1_000, 99_999_999)).toBe(false);
  });

  it("explains failed checks, and stays quiet when the person cancels", () => {
    expect(unlockFailure("user_cancel")).toBe("cancelled");
    expect(unlockFailure("lockout")).toEqual({ message: expect.stringMatching(/Too many attempts/) });
    expect(unlockFailure("passcode_not_set")).toEqual({ message: expect.stringMatching(/no longer has a screen lock/) });
    expect(unlockFailure("authentication_failed")).toEqual({ message: "That did not work. Try again." });
  });
});

describe("AppLockProvider", () => {
  beforeEach(() => {
    mockFiles.clear();
    mockAuthenticate.mockReset();
    mockSignOut.mockReset();
  });

  it("turns on only after the person confirms it's them, for this person only", async () => {
    mockAuthenticate.mockResolvedValue({ success: true });
    await render(app(false));
    expect(await screen.findByText(/^Method: (Touch ID|your fingerprint)$/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Toggle" }));
    expect(mockAuthenticate).toHaveBeenCalledWith(expect.objectContaining({ promptMessage: "Confirm it's you to turn on the app lock", disableDeviceFallback: false }));
    expect(screen.getByText("Lock on")).toBeOnTheScreen();
    expect(JSON.parse(mockFiles.get("app-settings.json") ?? "{}")).toEqual({ appLockUid: UID });
  });

  it("stays off when the check fails, and says why", async () => {
    mockAuthenticate.mockResolvedValue({ success: false, error: "lockout" });
    await render(app(false));
    await fireEvent.press(screen.getByRole("button", { name: "Toggle" }));
    expect(screen.getByText("Lock off")).toBeOnTheScreen();
    expect(screen.getByText(/Too many attempts/)).toBeOnTheScreen();
    expect(mockFiles.has("app-settings.json")).toBe(false);
  });

  it("asks straight away when a restored sign-in opens with the lock on, and unlocks", async () => {
    mockFiles.set("app-settings.json", JSON.stringify({ appLockUid: UID }));
    mockAuthenticate.mockResolvedValue({ success: true });
    await render(app(true));
    expect(mockAuthenticate).toHaveBeenCalledWith(expect.objectContaining({ promptMessage: "Unlock EstateOS" }));
    expect(screen.queryByText("EstateOS is locked")).toBeNull();
  });

  it("stays locked when the person cancels, with Unlock and Sign out", async () => {
    mockFiles.set("app-settings.json", JSON.stringify({ appLockUid: UID }));
    mockAuthenticate.mockResolvedValue({ success: false, error: "user_cancel" });
    await render(app(true));
    expect(screen.getByText("EstateOS is locked")).toBeOnTheScreen();
    mockAuthenticate.mockResolvedValue({ success: true });
    await fireEvent.press(screen.getByRole("button", { name: "Unlock" }));
    expect(screen.queryByText("EstateOS is locked")).toBeNull();
  });

  it("does not lock a password sign-in just made, or another person's session", async () => {
    mockFiles.set("app-settings.json", JSON.stringify({ appLockUid: UID }));
    await render(app(false));
    expect(screen.queryByText("EstateOS is locked")).toBeNull();
    mockFiles.set("app-settings.json", JSON.stringify({ appLockUid: "someone-else" }));
    await render(app(true));
    expect(screen.queryByText("EstateOS is locked")).toBeNull();
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it("locks again after more than a minute in the background", async () => {
    mockFiles.set("app-settings.json", JSON.stringify({ appLockUid: UID }));
    let onChange: (state: string) => void = () => undefined;
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      onChange = handler as (state: string) => void;
      return { remove: () => undefined };
    });
    const now = jest.spyOn(Date, "now");
    mockAuthenticate.mockResolvedValue({ success: false, error: "user_cancel" });
    await render(app(false));
    now.mockReturnValue(1_000);
    await act(async () => { onChange("background"); });
    expect(screen.getByText("EstateOS is locked")).toBeOnTheScreen(); // the app switcher cover
    now.mockReturnValue(1_000 + LOCK_AFTER_MS + 1);
    await act(async () => { onChange("active"); });
    expect(screen.getByRole("button", { name: "Unlock" })).toBeOnTheScreen();
    spy.mockRestore();
    now.mockRestore();
  });
});
