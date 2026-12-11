import { Stack } from "expo-router";

import { useTheme } from "@/design/theme";

/** The Leads tab: the list, and each lead pushed on top of it, with the tab bar kept in view. */
export default function LeadsLayout() {
  const { colors, materials } = useTheme();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: materials.canvas },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: materials.canvas },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.foreground },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: "Leads" }} />
      <Stack.Screen name="[leadId]" options={{ title: "", headerBackTitle: "Leads" }} />
    </Stack>
  );
}
