import { useNavigation, useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useEffect } from "react";

import { useInboxCounts } from "@/api/queries";
import { useActiveCompany } from "@/features/company/active-company";
import { useColors } from "@/theme";

/** Trigger names: Today is a group, so its screen is the app's home, "/". */
const TABS = {
  "(today)": "Today",
  leads: "Leads",
  inbox: "Inbox",
  inventory: "Inventory",
  "ask-ai": "Ask AI",
} as const;
type Tab = keyof typeof TABS;
const isTab = (value: string | undefined): value is Tab => value !== undefined && value in TABS;

/**
 * The native tab bar (DESIGN_SPEC.md, section 2): translucent, tint on the active tab, filled
 * symbol when selected, the unread count on Inbox. Tab switches get the platform's own behaviour.
 */
export default function TabsLayout() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const unread = useInboxCounts(company.id).data?.UNREAD ?? 0;

  // Screens pushed over the tabs (Agenda, Lead detail, Chat, Property) show "‹ Today", "‹ Leads"…:
  // the native back button takes the previous route's title, so this route takes the active tab's.
  // While a pushed screen is on top, the segments name it, so the title keeps the last tab's.
  const navigation = useNavigation();
  const segments = useSegments();
  const tab = segments[1] === "(tabs)" ? segments[2] : undefined;
  useEffect(() => {
    if (isTab(tab)) navigation.setOptions({ title: TABS[tab] });
  }, [navigation, tab]);

  return (
    <NativeTabs
      tintColor={colors.tint}
      iconColor={{ default: colors.secondaryLabel, selected: colors.tint }}
      labelStyle={{ default: { fontSize: 10, fontWeight: "500", color: colors.secondaryLabel }, selected: { fontSize: 10, fontWeight: "600", color: colors.tint } }}
      backgroundColor={colors.tabBarBg}
      blurEffect="systemChromeMaterial"
      badgeBackgroundColor={colors.badge}
      // Android's Material bar shows only the selected tab's label with five tabs; every tab is labelled.
      labelVisibilityMode="labeled"
    >
      <NativeTabs.Trigger name="(today)">
        <NativeTabs.Trigger.Label>{TABS["(today)"]}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="leads">
        <NativeTabs.Trigger.Label>{TABS.leads}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "person.2", selected: "person.2.fill" }} md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="inbox">
        <NativeTabs.Trigger.Label>{TABS.inbox}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "bubble.left", selected: "bubble.left.fill" }} md="chat_bubble" />
        {/* Android shows a hidden badge's "0", so there is no badge at all when nothing is unread. */}
        {unread > 0 ? <NativeTabs.Trigger.Badge>{unread > 99 ? "99+" : String(unread)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="inventory">
        <NativeTabs.Trigger.Label>{TABS.inventory}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "building.2", selected: "building.2.fill" }} md="apartment" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="ask-ai">
        <NativeTabs.Trigger.Label>{TABS["ask-ai"]}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "sparkles", selected: "sparkles" }} md="auto_awesome" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
