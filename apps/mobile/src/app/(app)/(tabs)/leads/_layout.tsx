import { Stack } from "expo-router";

import { useTheme } from "@/design/theme";

/** The Leads tab: the list, and each lead pushed on top of it, with the tab bar kept in view. */
export default function LeadsLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.foreground },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: "Leads" }} />
      <Stack.Screen name="[leadId]" options={{ title: "", headerBackTitle: "Leads" }} />
    </Stack>
  );
}
