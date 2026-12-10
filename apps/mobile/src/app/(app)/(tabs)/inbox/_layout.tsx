import { Stack } from "expo-router";

import { useTheme } from "@/design/theme";

/** The Inbox tab: the conversation list, and each conversation pushed on top of it. */
export default function InboxLayout() {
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
      <Stack.Screen name="index" options={{ headerShown: false, title: "Inbox" }} />
      <Stack.Screen name="[conversationId]" options={{ title: "", headerBackTitle: "Inbox" }} />
    </Stack>
  );
}
