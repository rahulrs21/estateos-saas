import { spacing } from "@estateos/shared/tokens";
import { Stack } from "expo-router";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useMe } from "@/api/queries";
import { useSession } from "@/auth/session";
import { Button } from "@/design/button";
import { BlockingScreen, FullScreenLoader } from "@/design/states";
import { ToastProvider } from "@/design/toast";
import { PushProvider } from "@/features/push/push-provider";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { ActiveCompanyProvider } from "@/features/company/active-company";
import { CompanyPicker } from "@/features/company/company-picker";
import { AppLockProvider } from "@/features/lock/app-lock";
import { formSheetOptions, largeTitleOptions, modalOptions, pushOptions } from "@/navigation/options";
import { useColors } from "@/theme";

/**
 * Everything after sign-in. The server decides which companies the person belongs to and which
 * one is active; nothing inside renders until it has answered.
 */
export default function SignedInLayout() {
  const { state } = useSession();
  if (state.status !== "signedIn") return null;
  // The lock covers everything after sign-in, including the company list and blocking screens.
  return (
    <AppLockProvider uid={state.identity.uid} restored={state.restored}>
      <Workspace />
    </AppLockProvider>
  );
}

function Workspace() {
  const theme = useTheme();
  const colors = useColors();
  const { signOut } = useSession();
  const me = useMe();

  if (me.isPending) return <FullScreenLoader label="Loading your workspace" />;

  if (me.isError) {
    return (
      <BlockingScreen
        icon="warning"
        title="Your workspace did not load"
        message={me.error instanceof ApiError ? me.error.message : "Try again in a moment."}
      >
        <Button title="Try again" loading={me.isRefetching} onPress={() => me.refetch()} />
        <Button title="Sign out" variant="plain" onPress={() => signOut()} />
      </BlockingScreen>
    );
  }

  const { data } = me;
  if (!data.companies.length) {
    return (
      <BlockingScreen
        icon="building"
        title="No company yet"
        message={data.hasPendingInvitations
          ? "You have an invitation waiting. Accept it in EstateOS on the web, then check again here."
          : "Create your company in EstateOS on the web, or ask your administrator to invite you. Then check again here."}
      >
        <Button title="Check again" loading={me.isRefetching} onPress={() => me.refetch()} />
        <Button title="Sign out" variant="plain" onPress={() => signOut()} />
      </BlockingScreen>
    );
  }

  if (!data.activeCompany) return <ChooseCompany companies={data.companies} onSignOut={() => signOut()} />;

  return (
    <ActiveCompanyProvider value={{ company: data.activeCompany, me: data }}>
      <ToastProvider>
        <PushProvider companyId={data.activeCompany.id}>
          <Stack screenOptions={{ contentStyle: { backgroundColor: colors.groupedBackground } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Today" }} />
            {/* Pushed over the tabs, so the tab bar hides (DESIGN_SPEC.md, section 2). */}
            {/* Agenda draws its own green header with the week (rich look). */}
            <Stack.Screen name="agenda" options={{ ...pushOptions(colors), title: "Agenda", headerShown: false }} />
            {/* Lead detail draws its own green header (rich look), so the native bar is hidden; swipe back still works. */}
            <Stack.Screen name="lead/[leadId]" options={{ ...pushOptions(colors), title: "Lead", headerShown: false }} />
            {/* Chat draws its own taller bar (avatar and name), as Messages does; swipe back still works. */}
            <Stack.Screen name="chat/[conversationId]" options={{ ...pushOptions(colors, colors.surface), title: "Chat", headerShown: false }} />
            {/* Property detail runs its photo to the top edge with frosted buttons over it, so it draws its own top. */}
            <Stack.Screen name="property/[propertyId]" options={{ ...pushOptions(colors), title: "Property", headerShown: false }} />
            {/* Contacts and a contact draw their own green header (rich look), like Lead detail. */}
            <Stack.Screen name="contacts" options={{ ...pushOptions(colors), title: "Contacts", headerShown: false }} />
            <Stack.Screen name="contact/[contactId]" options={{ ...pushOptions(colors), title: "Contact", headerShown: false }} />
            <Stack.Screen name="projects" options={{ ...pushOptions(colors), title: "Projects", headerShown: false }} />
            <Stack.Screen name="email/[conversationId]/[messageId]" options={{ ...pushOptions(colors), title: "Email", headerShown: false }} />
            <Stack.Screen name="project/[projectId]" options={{ ...pushOptions(colors), title: "Project", headerShown: false }} />
            <Stack.Screen name="developer/[developerId]" options={{ ...pushOptions(colors), title: "Developer", headerShown: false }} />
            <Stack.Screen name="pipeline" options={{ ...pushOptions(colors), title: "Pipeline", headerShown: false }} />
            <Stack.Screen
              name="book-viewing"
              // The rich look draws the sheet's own green top with a close button, so the native bar is hidden.
              options={{ ...formSheetOptions(colors, "Book Viewing"), headerShown: false }}
            />
            {/* Temporary: the component gallery, development builds only (gallery.tsx). */}
            <Stack.Screen name="gallery" options={largeTitleOptions(colors, "Components")} />
            <Stack.Screen
              name="account"
              // The rich look draws its own green top with a round Done button, so the native bar is hidden.
              options={{ ...modalOptions(colors, "Account"), headerShown: false }}
            />
            <Stack.Screen
              name="new-lead"
              // The rich look draws the sheet's own green top with a close button, so the native bar is hidden.
              // On Android a form sheet can always be dragged away (react-native-screens does not let it
              // be stopped), which closed the form before "Discard this lead?" could ask and left
              // "Keep Editing" with no screen. A modal there only closes through the question.
              options={{ ...formSheetOptions(colors, "New Lead"), ...(Platform.OS === "android" ? { presentation: "modal" as const } : null), headerShown: false }}
            />
            <Stack.Screen
              name="switch-company"
              options={{
                presentation: "formSheet",
                sheetAllowedDetents: "fitToContents",
                sheetGrabberVisible: true,
                title: "Switch company",
                headerShadowVisible: false,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="lead-stage"
              options={{
                presentation: "formSheet",
                sheetAllowedDetents: "fitToContents",
                sheetGrabberVisible: true,
                title: "Change stage",
                headerShadowVisible: false,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="lead-form"
              options={{
                presentation: "modal",
                title: "Lead",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="lead-follow-up"
              options={{
                presentation: "modal",
                title: "Schedule follow-up",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="lead-assign"
              options={{
                presentation: "modal",
                title: "Assign lead",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="conversation-manage"
              options={{
                presentation: "modal",
                title: "Conversation details",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="conversation-template"
              options={{
                presentation: "modal",
                title: "WhatsApp template",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="copilot-history"
              options={{
                presentation: "modal",
                title: "Conversations",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.materials.canvas },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="voice-check"
              options={{
                title: "Voice check",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.materials.canvas },
                headerTitleStyle: { color: theme.colors.foreground },
                headerBackTitle: "Back",
              }}
            />
            <Stack.Screen
              name="notifications"
              options={{
                title: "Notifications",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.materials.canvas },
                headerTitleStyle: { color: theme.colors.foreground },
                headerBackTitle: "Back",
              }}
            />
            <Stack.Screen
              name="attachment"
              options={{
                presentation: "fullScreenModal",
                title: "Photo",
                headerShadowVisible: false,
                headerTintColor: "#ffffff",
                headerStyle: { backgroundColor: "#000000" },
                headerTitleStyle: { color: "#ffffff" },
                contentStyle: { backgroundColor: "#000000" },
              }}
            />
            <Stack.Screen
              name="conversation-link"
              options={{
                presentation: "modal",
                title: "Link to a lead",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
            <Stack.Screen
              name="lead-note"
              options={{
                presentation: "modal",
                title: "Add note",
                headerShadowVisible: false,
                headerTintColor: theme.colors.primary,
                headerStyle: { backgroundColor: theme.colors.background },
                headerTitleStyle: { color: theme.colors.foreground },
              }}
            />
          </Stack>
        </PushProvider>
      </ToastProvider>
    </ActiveCompanyProvider>
  );
}

function ChooseCompany({ companies, onSignOut }: { companies: Parameters<typeof CompanyPicker>[0]["companies"]; onSignOut: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[styles.choose, { paddingTop: insets.top + spacing[10], paddingBottom: insets.bottom + spacing[6] }]}>
      <View style={styles.chooseHeading}>
        <Text variant="title1" accessibilityRole="header">Choose a company</Text>
        <Text tone="muted">You belong to more than one company. Pick the one to work in; you can switch later from Account.</Text>
      </View>
      <CompanyPicker companies={companies} activeId={null} />
      <Button title="Sign out" variant="plain" onPress={onSignOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  choose: { paddingHorizontal: spacing[4], gap: spacing[6], maxWidth: 560, width: "100%", alignSelf: "center" },
  chooseHeading: { gap: spacing[2], paddingHorizontal: spacing[2] },
});
