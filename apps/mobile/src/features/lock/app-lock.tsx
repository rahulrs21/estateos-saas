import { spacing } from "@estateos/shared/tokens";
import { requireOptionalNativeModule } from "expo";
import { File, Paths } from "expo-file-system";
import type * as LocalAuthenticationModule from "expo-local-authentication";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Modal, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/auth/session";
import { Button } from "@/design/button";
import { Aurora, Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";

import { lockedAtStart, lockEnabledFor, lockOnReturn, parseLockSettings, unlockFailure, type LockSettings, type UnlockOutcome } from "./lock-rules";

/*
 * The app lock (docs/MOBILE_APP.md#app-lock): when turned on, EstateOS asks for Face ID, a
 * fingerprint or the phone's screen lock when it opens, and when it comes back after a minute in
 * the background, and hides its content in the app switcher. The choice is stored on this phone
 * for the person who made it. The check happens on the phone; EstateOS never sees biometrics.
 */

type LocalAuthentication = typeof LocalAuthenticationModule;
let cachedAuth: LocalAuthentication | null | undefined;

/**
 * expo-local-authentication, only when the installed build includes it. The native module is
 * checked first: in development, a module that fails while loading is reported as a crash even
 * inside try/catch, so an older build must never load it.
 */
function localAuth(): LocalAuthentication | null {
  if (cachedAuth === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
      cachedAuth = requireOptionalNativeModule("ExpoLocalAuthentication") ? require("expo-local-authentication") as LocalAuthentication : null;
    } catch {
      cachedAuth = null;
    }
  }
  return cachedAuth;
}

const settingsFile = () => new File(Paths.document, "app-settings.json");

/** Out of sight: in the background or the app switcher. ("unknown" at launch counts as in front.) */
const isHidden = (state: string | null | undefined) => state === "background" || state === "inactive";

function readLockSettings(): LockSettings {
  try {
    const file = settingsFile();
    return parseLockSettings(file.exists ? file.textSync() : null);
  } catch {
    return parseLockSettings(null);
  }
}

/** How this phone checks it's you, in words, or null when it has no screen lock (or the build lacks the module). */
async function describeMethod(): Promise<string | null> {
  const auth = localAuth();
  if (!auth) return null;
  try {
    const level = await auth.getEnrolledLevelAsync();
    if (level === auth.SecurityLevel.NONE) return null;
    if (level === auth.SecurityLevel.SECRET) return "your screen lock";
    const types = await auth.supportedAuthenticationTypesAsync();
    if (types.includes(auth.AuthenticationType.FACIAL_RECOGNITION)) return Platform.OS === "ios" ? "Face ID" : "face unlock";
    if (types.includes(auth.AuthenticationType.FINGERPRINT)) return Platform.OS === "ios" ? "Touch ID" : "your fingerprint";
    return "your screen lock";
  } catch {
    return null;
  }
}

async function checkItsYou(promptMessage: string): Promise<UnlockOutcome> {
  const auth = localAuth();
  if (!auth) return { message: "The app lock needs the newest version of the app." };
  try {
    const result = await auth.authenticateAsync({ promptMessage, cancelLabel: "Cancel", disableDeviceFallback: false });
    return result.success ? "unlocked" : unlockFailure(result.error);
  } catch {
    return unlockFailure("unknown");
  }
}

interface AppLockValue {
  enabled: boolean;
  /** "Face ID", "your fingerprint" or "your screen lock"; null when the phone cannot lock the app. */
  method: string | null;
  /** Resolves to a message to show, or null when the change was made. */
  setEnabled: (next: boolean) => Promise<string | null>;
}

const AppLockContext = createContext<AppLockValue | null>(null);

export function useAppLock(): AppLockValue {
  const value = useContext(AppLockContext);
  if (!value) throw new Error("useAppLock must be used inside AppLockProvider.");
  return value;
}

export function AppLockProvider({ uid, restored, children }: { uid: string; restored: boolean; children: ReactNode }) {
  const [settings, setSettings] = useState(readLockSettings);
  const enabled = lockEnabledFor(settings, uid);
  const [locked, setLocked] = useState(() => lockedAtStart(enabled, restored));
  const [hidden, setHidden] = useState(() => isHidden(AppState.currentState));
  const [method, setMethod] = useState<string | null>(null);
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    let current = true;
    void describeMethod().then(next => { if (current) setMethod(next); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", next => {
      if (!isHidden(next)) {
        setHidden(false);
        if (lockOnReturn(enabled, hiddenAt.current, Date.now())) setLocked(true);
        hiddenAt.current = null;
        return;
      }
      setHidden(true);
      if (next === "background" && hiddenAt.current === null) hiddenAt.current = Date.now();
    });
    return () => subscription.remove();
  }, [enabled]);

  const setEnabled = useCallback(async (next: boolean) => {
    if (next) {
      const outcome = await checkItsYou("Confirm it's you to turn on the app lock");
      if (outcome === "cancelled") return null;
      if (outcome !== "unlocked") return outcome.message;
    }
    const updated: LockSettings = { appLockUid: next ? uid : null };
    try {
      await settingsFile().write(JSON.stringify(updated));
    } catch {
      return "The setting could not be saved on this phone. Try again.";
    }
    setSettings(updated);
    return null;
  }, [uid]);

  const value = useMemo(() => ({ enabled, method, setEnabled }), [enabled, method, setEnabled]);
  const unlocked = useCallback(() => setLocked(false), []);

  return (
    <AppLockContext.Provider value={value}>
      {children}
      {locked || (enabled && hidden) ? <LockScreen locked={locked} method={method} onUnlocked={unlocked} /> : null}
    </AppLockContext.Provider>
  );
}

/** Covers everything, modals included. Locked, it asks straight away and offers sign-out. */
function LockScreen({ locked, method, onUnlocked }: { locked: boolean; method: string | null; onUnlocked: () => void }) {
  const { materials, tiles } = useTheme();
  const insets = useSafeAreaInsets();
  const { signOut } = useSession();
  const [message, setMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const unlock = useCallback(async () => {
    setChecking(true);
    setMessage(null);
    const outcome = await checkItsYou("Unlock EstateOS");
    setChecking(false);
    if (outcome === "unlocked") onUnlocked();
    else if (outcome !== "cancelled") setMessage(outcome.message);
  }, [onUnlocked]);

  // Ask as soon as the lock appears while the app is in front.
  useEffect(() => {
    if (!locked || isHidden(AppState.currentState)) return;
    let current = true;
    void checkItsYou("Unlock EstateOS").then(outcome => {
      if (!current) return;
      if (outcome === "unlocked") onUnlocked();
      else if (outcome !== "cancelled") setMessage(outcome.message);
    });
    return () => { current = false; };
  }, [locked, onUnlocked]);

  return (
    <Modal visible animationType="none" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={[styles.fill, { backgroundColor: materials.canvas, paddingTop: insets.top, paddingBottom: insets.bottom + spacing[6] }]}>
        <Aurora colors={materials.aurora} height={420} />
        <View style={styles.body}>
          <Gradient colors={materials.brand} style={styles.mark}>
            <Icon name="lock" size={34} color={materials.brandText} />
          </Gradient>
          <Text variant="title2" weight="800" align="center" accessibilityRole="header">EstateOS is locked</Text>
          {locked ? <Text tone="muted" align="center">{`Unlock with ${method ?? "your screen lock"} to continue.`}</Text> : null}
          {message ? (
            <View accessible accessibilityRole="alert" style={[styles.notice, { backgroundColor: tiles.rose.bg }]}>
              <Icon name="warning" size={16} color={tiles.rose.fg} />
              <Text variant="footnote" style={[styles.flex, { color: tiles.rose.fg }]}>{message}</Text>
            </View>
          ) : null}
        </View>
        {locked ? (
          <View style={styles.actions}>
            <Button title="Unlock" icon="lock" loading={checking} onPress={() => { void unlock(); }} />
            <Button title="Sign out" variant="plain" onPress={() => { void signOut(); }} />
            <Text variant="caption" tone="muted" align="center">You can sign in again with your password.</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  body: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing[3], paddingHorizontal: spacing[6] },
  mark: { width: 76, height: 76, borderRadius: 24, alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: spacing[2] },
  notice: { flexDirection: "row", alignItems: "center", gap: spacing[2], borderRadius: 14, paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  actions: { gap: spacing[2], paddingHorizontal: spacing[6] },
});
