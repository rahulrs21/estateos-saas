import { requireOptionalNativeModule } from "expo";
import { File, Paths } from "expo-file-system";
import type * as LocalAuthenticationModule from "expo-local-authentication";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, AppState, Modal, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/auth/session";
import { LinearGradient } from "expo-linear-gradient";

import { AuroraBackground } from "@/components/ui/backgrounds/aurora-background";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useLightStatusBarWhileShown } from "@/lib/status-bar";
import { useColors } from "@/theme";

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

/** Covers everything, modals included, on the brand's green with a soft aurora. Locked, it asks straight away and offers sign-out. */
function LockScreen({ locked, method, onUnlocked }: { locked: boolean; method: string | null; onUnlocked: () => void }) {
  const colors = useColors();
  useLightStatusBarWhileShown();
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
      <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.fill, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.aurora]}><AuroraBackground stars={false} /></View>
        <View style={styles.body}>
          <View style={styles.mark}><Glyph name="lock" size={32} color={colors.heroEnd} /></View>
          <Text variant="title1" weight="700" accessibilityRole="header" style={[styles.center, { color: colors.onHero }]}>EstateOS is locked</Text>
          {locked ? <Text variant="body" style={[styles.center, { color: colors.onHeroMuted }]}>{`Unlock with ${method ?? "your screen lock"} to continue.`}</Text> : null}
          {message ? (
            <View accessible accessibilityRole="alert" style={styles.notice}>
              <Glyph name="warning" size={16} color="#FFFFFF" />
              <Text variant="footnote" style={[styles.flex, { color: "#FFFFFF" }]}>{message}</Text>
            </View>
          ) : null}
        </View>
        {locked ? (
          <View style={styles.actions}>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="Unlock"
              accessibilityState={{ busy: checking, disabled: checking }}
              disabled={checking}
              onPress={() => { void unlock(); }}
              style={styles.unlock}
            >
              {checking ? <ActivityIndicator color={colors.heroEnd} /> : (
                <>
                  <Glyph name="lock" size={18} color={colors.heroEnd} />
                  <Text variant="headline" style={{ color: colors.heroEnd }}>Unlock</Text>
                </>
              )}
            </PressScale>
            <PressScale accessibilityRole="button" accessibilityLabel="Sign out" onPress={() => { void signOut(); }} style={styles.signOut}>
              <Text variant="headline" style={{ color: colors.onHero }}>Sign Out</Text>
            </PressScale>
            <Text variant="caption" style={[styles.center, { color: colors.onHeroMuted }]}>You can sign in again with your password.</Text>
          </View>
        ) : null}
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  aurora: { opacity: 0.45 },
  center: { textAlign: "center" },
  body: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 28 },
  mark: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", marginBottom: 8 },
  notice: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "rgba(255,59,48,0.35)" },
  actions: { gap: 10, paddingHorizontal: 24 },
  unlock: { minHeight: 54, borderRadius: 27, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#FFFFFF" },
  signOut: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.14)" },
});
