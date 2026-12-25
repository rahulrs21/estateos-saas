import { updateRequirement } from "@estateos/shared/mobile";
import { QueryClientProvider } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Stack, ThemeProvider, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useVersionPolicy } from "@/api/queries";
import { connectQueryLifecycle, createQueryClient } from "@/api/query-client";
import { SessionProvider, useSession } from "@/auth/session";
import { PrimaryButton } from "@/components/ui/buttons";
import { DialogHost } from "@/components/ui/glass-dialog";
import { BlockingScreen } from "@/components/ui/states";
import { navigationTheme } from "@/navigation/options";
import { useColors, useScheme } from "@/theme";
import { watchSolidSetting } from "@/theme/glass";
import { appConfig } from "@/lib/app-config";
import { useLightTop } from "@/lib/status-bar";
import { TextScaleProvider } from "@/lib/text-scale";
import { reportError, tagCrashReports } from "@/lib/crash-reporting";
import { applyAppearance, readAppearance } from "@/features/appearance/appearance";
import { clearWidget } from "@/features/widget/widget-sync";

SplashScreen.preventAutoHideAsync();
// Light, dark or the phone's setting, and Liquid Glass, as chosen in Account.
applyAppearance(readAppearance());
tagCrashReports(appConfig().variant);

const queryClient = createQueryClient();

/**
 * A screen that failed to render: the error is reported to Crashlytics and the person can try
 * again, instead of the app closing. Expo Router shows this in place of the broken screen.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { reportError(error, "a screen"); }, [error]);
  useEffect(() => { void SplashScreen.hideAsync().catch(() => undefined); }, []);
  return (
    <View style={{ flex: 1 }}>
      <BlockingScreen icon="warning" title="Something went wrong" message="This screen hit a problem and was reported to the EstateOS team. Try again, or restart the app if it keeps happening.">
        <PrimaryButton title="Try Again" onPress={() => { void retry(); }} />
      </BlockingScreen>
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => connectQueryLifecycle(), []);
  useEffect(() => watchSolidSetting(), []);
  // Again with each new window: after leaving with Back, Android opens the app in a new one that has
  // forgotten light or dark, while this code keeps running.
  useEffect(() => applyAppearance(readAppearance()), []);
  return (
    // Gestures need one root for the whole app.
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <TextScaleProvider>
            <RootNavigator />
            <DialogHost />
          </TextScaleProvider>
        </SessionProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}


function RootNavigator() {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const lightTop = useLightTop();
  const { state } = useSession();
  const policy = useVersionPolicy();
  const ready = state.status !== "initializing";

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // Signed out, here or because the session ended: nothing stays on the home screen.
  useEffect(() => {
    if (state.status === "signedOut") clearWidget();
  }, [state.status]);

  // The splash screen stays up until Firebase has restored (or ruled out) a sign-in.
  if (!ready) return null;

  // A failed policy request never blocks the app; only an explicit server minimum does.
  const required = policy.data && updateRequirement(Constants.expoConfig?.version ?? "", policy.data) === "required";

  return (
    <ThemeProvider value={navigationTheme(colors, dark)}>
      <StatusBar style={dark || lightTop ? "light" : "dark"} />
      {required ? (
        <BlockingScreen
          icon="update"
          title="Update EstateOS"
          message="This version of the app is no longer supported. Install the latest version from the App Store or Google Play to continue."
        />
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.groupedBackground } }}>
          <Stack.Protected guard={state.status === "signedIn"}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={state.status === "signedOut"}>
            {/* First, so signing out (or a first launch) lands on the welcome screen, as the website's logo leads to its landing page. */}
            <Stack.Screen name="welcome" />
            <Stack.Screen name="sign-in" />
            {/* A rich sheet with its own green top (forgot-password.tsx). */}
            <Stack.Screen name="forgot-password" options={{ presentation: "modal", title: "Reset Password", contentStyle: { backgroundColor: colors.groupedBackground } }} />
          </Stack.Protected>
        </Stack>
      )}
    </ThemeProvider>
  );
}
