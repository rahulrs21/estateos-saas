import { Stack } from "expo-router";
import { useEffect } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useMe } from "@/api/queries";
import { useSession } from "@/auth/session";
import { PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { BlockingScreen, FullScreenLoader } from "@/components/ui/states";
import { ToastProvider } from "@/components/ui/toast";
import { CallReturn } from "@/features/calls/call-return";
import { PushProvider } from "@/features/push/push-provider";
import { VideoCallProvider } from "@/features/video/video-call-provider";
import { HeroHeader } from "@/components/ui/hero-header";
import { ActiveCompanyProvider } from "@/features/company/active-company";
import { CompanyPicker } from "@/features/company/company-picker";
import { leadAnimation } from "@/features/leads/lead-transition";
import { AppLockProvider } from "@/features/lock/app-lock";
import { clearWidget, WidgetSync } from "@/features/widget/widget-sync";
import { formSheetOptions, largeTitleOptions, modalOptions, pushOptions, richSheetOptions } from "@/navigation/options";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** A link from the app icon or the widget opens its screen over the tabs, so Back leads to Today. */
export const unstable_settings = { anchor: "(tabs)" };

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
  const colors = useColors();
  const { signOut } = useSession();
  const me = useMe();
  const noCompany = me.data !== undefined && !me.data.activeCompany;

  // Removed from the company, or none chosen: its figures leave the home screen too.
  useEffect(() => { if (noCompany) clearWidget(); }, [noCompany]);

  if (me.isPending) return <FullScreenLoader label="Loading your workspace" />;

  if (me.isError) {
    return (
      <BlockingScreen
        icon="warning"
        title="Your workspace did not load"
        message={me.error instanceof ApiError ? me.error.message : "Try again in a moment."}
      >
        <PrimaryButton title="Try Again" loading={me.isRefetching} onPress={() => { void me.refetch(); }} />
        <TintedButton title="Sign Out" onPress={() => { void signOut(); }} />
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
        <PrimaryButton title="Check Again" loading={me.isRefetching} onPress={() => { void me.refetch(); }} />
        <TintedButton title="Sign Out" onPress={() => { void signOut(); }} />
      </BlockingScreen>
    );
  }

  if (!data.activeCompany) return <ChooseCompany companies={data.companies} onSignOut={() => signOut()} />;

  return (
    <ActiveCompanyProvider value={{ company: data.activeCompany, me: data }}>
      <ToastProvider>
        <PushProvider companyId={data.activeCompany.id}>
          <CallReturn companyId={data.activeCompany.id} />
          <WidgetSync />
          {/* A video call goes on over every screen, so it lives around them. */}
          <VideoCallProvider companyId={data.activeCompany.id}>
          <Stack screenOptions={{ contentStyle: { backgroundColor: colors.groupedBackground } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Today" }} />
            {/* Pushed over the tabs, so the tab bar hides (DESIGN_SPEC.md, section 2). */}
            {/* Agenda draws its own green header with the week (rich look). */}
            <Stack.Screen name="agenda" options={{ ...pushOptions(colors), title: "Agenda", headerShown: false }} />
            {/* Lead detail draws its own green header (rich look), so the native bar is hidden; swipe back still works. */}
            {/* From its card, the screen fades in while the avatar travels to the header (lead-transition). */}
            <Stack.Screen name="lead/[leadId]" options={({ route }) => ({ ...pushOptions(colors), title: "Lead", headerShown: false, ...leadAnimation(route.params) })} />
            {/* Chat draws its own taller bar (avatar and name), as Messages does; swipe back still works. */}
            <Stack.Screen name="chat/[conversationId]" options={{ ...pushOptions(colors, colors.surface), title: "Chat", headerShown: false }} />
            {/* Property detail runs its photo to the top edge with frosted buttons over it, so it draws its own top. */}
            <Stack.Screen name="property/[propertyId]" options={{ ...pushOptions(colors), title: "Property", headerShown: false }} />
            {/* Ask AI about the record on screen, over it, so Back returns there. */}
            <Stack.Screen name="ask-about" options={{ ...pushOptions(colors), title: "Ask AI", headerShown: false }} />
            <Stack.Screen name="pipeline-summary" options={richSheetOptions(colors, "Pipeline Summary")} />
            {/* One search across leads, contacts and properties, from Today. */}
            <Stack.Screen name="search" options={{ ...pushOptions(colors), title: "Search", headerShown: false }} />
            {/* Contacts and a contact draw their own green header (rich look), like Lead detail. */}
            <Stack.Screen name="contacts" options={{ ...pushOptions(colors), title: "Contacts", headerShown: false }} />
            <Stack.Screen name="contact/[contactId]" options={{ ...pushOptions(colors), title: "Contact", headerShown: false }} />
            {/* Calls and meetings (Phase 5): the lists and details draw their own green header, like Contacts. */}
            <Stack.Screen name="calls" options={{ ...pushOptions(colors), title: "Calls", headerShown: false }} />
            <Stack.Screen name="call/[callId]" options={{ ...pushOptions(colors), title: "Call", headerShown: false }} />
            <Stack.Screen name="meetings" options={{ ...pushOptions(colors), title: "Meetings", headerShown: false }} />
            <Stack.Screen name="video-calls" options={{ ...pushOptions(colors), title: "Video Calls", headerShown: false }} />
            <Stack.Screen name="video-call/[callId]" options={{ ...pushOptions(colors), title: "Video Call", headerShown: false }} />
            <Stack.Screen name="approvals" options={{ ...pushOptions(colors), title: "Approvals", headerShown: false }} />
            {/* Reports and campaigns (Phase 5), view only. */}
            <Stack.Screen name="reports" options={{ ...pushOptions(colors), title: "Reports", headerShown: false }} />
            <Stack.Screen name="marketing" options={{ ...pushOptions(colors), title: "Marketing", headerShown: false }} />
            {/* AI Content: the drafts and one draft draw their own green header; writing and editing are sheets. */}
            <Stack.Screen name="ai-content" options={{ ...pushOptions(colors), title: "AI Content", headerShown: false }} />
            <Stack.Screen name="ai-draft/[draftId]" options={{ ...pushOptions(colors), title: "Draft", headerShown: false }} />
            {/* Deals: the list and a deal draw their own green header; the forms are sheets. */}
            <Stack.Screen name="deals" options={{ ...pushOptions(colors), title: "Deals", headerShown: false }} />
            <Stack.Screen name="deal/[dealId]" options={{ ...pushOptions(colors), title: "Deal", headerShown: false }} />
            <Stack.Screen name="deal-form" options={richSheetOptions(colors, "Deal")} />
            <Stack.Screen name="deal-decision" options={richSheetOptions(colors, "Deal")} />
            <Stack.Screen name="deal-person" options={richSheetOptions(colors, "Add Person")} />
            <Stack.Screen name="deal-note" options={richSheetOptions(colors, "Add Note")} />
            <Stack.Screen name="team" options={{ ...pushOptions(colors), title: "Team", headerShown: false }} />
            <Stack.Screen name="campaign" options={{ ...pushOptions(colors), title: "Campaign", headerShown: false }} />
            <Stack.Screen name="meeting/[meetingId]" options={{ ...pushOptions(colors), title: "Meeting", headerShown: false }} />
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
              // The sheet draws its own title in the rich look.
              options={{ presentation: "formSheet", sheetAllowedDetents: "fitToContents", sheetGrabberVisible: true, title: "Switch Company", headerShown: false, contentStyle: { backgroundColor: colors.groupedBackground } }}
            />
            <Stack.Screen
              name="lead-stage"
              // The sheet draws its own title in the rich look.
              options={{
                presentation: "formSheet",
                sheetAllowedDetents: "fitToContents",
                sheetGrabberVisible: true,
                title: "Change Stage",
                headerShown: false,
                contentStyle: { backgroundColor: colors.groupedBackground },
              }}
            />
            <Stack.Screen name="lead-form" options={richSheetOptions(colors, "Lead")} />
            <Stack.Screen name="lead-follow-up" options={richSheetOptions(colors, "Schedule Follow-up")} />
            <Stack.Screen name="lead-shortlist-add" options={richSheetOptions(colors, "Add Property")} />
            <Stack.Screen name="lead-shortlist-item" options={richSheetOptions(colors, "Interest and Feedback")} />
            <Stack.Screen name="viewing-update" options={richSheetOptions(colors, "Viewing")} />
            <Stack.Screen name="property-form" options={richSheetOptions(colors, "Property")} />
            <Stack.Screen name="listing-form" options={richSheetOptions(colors, "Listing")} />
            <Stack.Screen name="contact-form" options={richSheetOptions(colors, "Contact")} />
            <Stack.Screen name="lead-assign" options={richSheetOptions(colors, "Assign Lead")} />
            <Stack.Screen name="conversation-manage" options={richSheetOptions(colors, "Conversation")} />
            <Stack.Screen name="conversation-template" options={richSheetOptions(colors, "WhatsApp Template")} />
            <Stack.Screen name="copilot-history" options={richSheetOptions(colors, "Conversations")} />
            {/* A development tool (voice-check.tsx): the plain native bar is enough. */}
            <Stack.Screen name="voice-check" options={{ ...pushOptions(colors), title: "Voice Check" }} />
            {/* Notifications draws its own green header (rich look). */}
            <Stack.Screen name="notifications" options={{ ...pushOptions(colors), title: "Notifications", headerShown: false }} />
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
            {/* One photo of a deal's papers, as private as the papers themselves. */}
            <Stack.Screen
              name="deal-photo"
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
            <Stack.Screen name="deal-documents" options={{ ...pushOptions(colors), title: "Documents", headerShown: false }} />
            <Stack.Screen name="deal-paper-reason" options={richSheetOptions(colors, "Document")} />
            <Stack.Screen name="deal-paper-other" options={richSheetOptions(colors, "Add Document")} />
            <Stack.Screen name="conversation-link" options={richSheetOptions(colors, "Link to a Lead")} />
            <Stack.Screen name="lead-note" options={richSheetOptions(colors, "Add Note")} />
            <Stack.Screen name="log-call" options={richSheetOptions(colors, "Log Call")} />
            <Stack.Screen name="call-edit" options={richSheetOptions(colors, "Edit Call")} />
            <Stack.Screen name="meeting-form" options={richSheetOptions(colors, "Meeting")} />
            <Stack.Screen name="video-call-form" options={richSheetOptions(colors, "Video Call")} />
            <Stack.Screen name="video-call-invite" options={richSheetOptions(colors, "Invite Colleagues")} />
            <Stack.Screen name="video-call-notes" options={richSheetOptions(colors, "Notes")} />
            <Stack.Screen name="approval-reject" options={richSheetOptions(colors, "Reject Request")} />
            <Stack.Screen name="team-invite" options={richSheetOptions(colors, "Invite")} />
            <Stack.Screen name="ai-content-new" options={richSheetOptions(colors, "Write with AI")} />
            <Stack.Screen name="ai-draft-edit" options={richSheetOptions(colors, "Edit Draft")} />
            <Stack.Screen name="ai-draft-rewrite" options={richSheetOptions(colors, "New Version")} />
            <Stack.Screen name="ai-draft-version" options={richSheetOptions(colors, "Version")} />
            <Stack.Screen name="meeting-held" options={richSheetOptions(colors, "Mark as Held")} />
          </Stack>
          </VideoCallProvider>
        </PushProvider>
      </ToastProvider>
    </ActiveCompanyProvider>
  );
}

function ChooseCompany({ companies, onSignOut }: { companies: Parameters<typeof CompanyPicker>[0]["companies"]; onSignOut: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Choose a Company" subtitle="Pick the one to work in; you can switch later from Account." />
      <ScrollView style={[styles.sheet, groundStyle(colors)]} contentContainerStyle={[styles.choose, { paddingBottom: insets.bottom + 24 }]}>
        <CompanyPicker companies={companies} activeId={null} />
        <TintedButton title="Sign Out" onPress={onSignOut} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  choose: { paddingHorizontal: space.screen, paddingTop: 20, gap: 20, maxWidth: 560, width: "100%", alignSelf: "center" },
});
