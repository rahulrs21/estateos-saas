import { updateRequirement } from "@estateos/shared/mobile";
import { QueryClientProvider } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

import { useVersionPolicy } from "@/api/queries";
import { connectQueryLifecycle, createQueryClient } from "@/api/query-client";
import { SessionProvider, useSession } from "@/auth/session";
import { BlockingScreen } from "@/design/states";
import { navigationTheme, useTheme } from "@/design/theme";

SplashScreen.preventAutoHideAsync();

const queryClient = createQueryClient();

export default function RootLayout() {
  useEffect(() => connectQueryLifecycle(), []);
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RootNavigator />
      </SessionProvider>
    </QueryClientProvider>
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
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
          <Stack.Protected guard={state.status === "signedIn"}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={state.status === "signedOut"}>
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
