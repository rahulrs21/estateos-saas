import "../global.css";
import "@/lib/nativewind-interop";

import { updateRequirement } from "@estateos/shared/mobile";
import { QueryClientProvider } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Stack, ThemeProvider, type ErrorBoundaryProps } from "expo-router";
import { colorScheme } from "nativewind";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useVersionPolicy } from "@/api/queries";
import { connectQueryLifecycle, createQueryClient } from "@/api/query-client";
import { SessionProvider, useSession } from "@/auth/session";
import { Button } from "@/design/button";
import { BlockingScreen } from "@/design/states";
import { navigationTheme, useTheme } from "@/design/theme";
import { appConfig } from "@/lib/app-config";
import { reportError, tagCrashReports } from "@/lib/crash-reporting";
import { applyAppearance, readAppearance } from "@/features/appearance/appearance";

SplashScreen.preventAutoHideAsync();
// NativeWind's dark: classes and the dark tokens follow the phone's light or dark setting.
colorScheme.set("system");
// Light, dark or the phone's setting, as chosen in Account.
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
        <Button title="Try again" onPress={() => { void retry(); }} />
      </BlockingScreen>
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => connectQueryLifecycle(), []);
  return (
    // Gestures (chart scrubbing, swipe actions, sheets) need one root for the whole app.
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <BottomSheetModalProvider>
            <RootNavigator />
          </BottomSheetModalProvider>
        </SessionProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const theme = useTheme();
  const { state } = useSession();
  const policy = useVersionPolicy();
  const ready = state.status !== "initializing";

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // The splash screen stays up until Firebase has restored (or ruled out) a sign-in.
  if (!ready) return null;

  // A failed policy request never blocks the app; only an explicit server minimum does.
  const required = policy.data && updateRequirement(Constants.expoConfig?.version ?? "", policy.data) === "required";

  return (
    <ThemeProvider value={navigationTheme(theme)}>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
      {required ? (
        <BlockingScreen
          icon="update"
          title="Update EstateOS"
          message="This version of the app is no longer supported. Install the latest version from the App Store or Google Play to continue."
        />
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.materials.canvas } }}>
          <Stack.Protected guard={state.status === "signedIn"}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={state.status === "signedOut"}>
            {/* First, so signing out (or a first launch) lands on the welcome screen, as the website's logo leads to its landing page. */}
            <Stack.Screen name="welcome" />
            <Stack.Screen name="sign-in" />
            <Stack.Screen
              name="forgot-password"
              options={{
                headerShown: true,
                title: "Reset password",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerTitleStyle: { color: theme.colors.foreground },
                headerStyle: { backgroundColor: theme.colors.background },
              }}
            />
          </Stack.Protected>
        </Stack>
      )}
    </ThemeProvider>
  );
}
