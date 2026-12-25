import { router, useNavigation, useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useInboxCounts } from "@/api/queries";
import { FloatingTabBar, TabBarScrollProvider, USES_FLOATING_TAB_BAR, type FloatingTab } from "@/components/ui/floating-tab-bar";
import { glassTargetRef } from "@/components/ui/glass-target";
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

/** The floating bar's tabs, in the same order as the triggers, with where each one goes. */
const FLOATING: (FloatingTab & { key: Tab; href: "/" | "/leads" | "/inbox" | "/inventory" | "/ask-ai" })[] = [
  { key: "(today)", label: TABS["(today)"], icon: "house", iconSelected: "houseFill", href: "/" },
  { key: "leads", label: TABS.leads, icon: "people", iconSelected: "peopleFill", href: "/leads" },
  { key: "inbox", label: TABS.inbox, icon: "bubble", iconSelected: "bubbleFill", href: "/inbox" },
  { key: "inventory", label: TABS.inventory, icon: "building", iconSelected: "buildingFill", href: "/inventory" },
  { key: "ask-ai", label: TABS["ask-ai"], icon: "sparkles", iconSelected: "sparkles", href: "/ask-ai" },
];

/**
 * The tab bar (DESIGN_SPEC.md, section 2). iPhone keeps the system bar (on iOS 26 it is Apple's
 * floating Liquid Glass bar). Android hides the Material bar and floats an Apple-style glass pill
 * over the screens instead (FloatingTabBar), with the native tabs still underneath, so each tab
 * keeps its state. Tab screens leave room for it with useTabBarSpace().
 */
export default function TabsLayout() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const unread = useInboxCounts(company.id).data?.UNREAD ?? 0;
  const badge = unread > 0 ? (unread > 99 ? "99+" : String(unread)) : null;

  // Screens pushed over the tabs (Agenda, Lead detail, Chat, Property) show "‹ Today", "‹ Leads"…:
  // the native back button takes the previous route's title, so this route takes the active tab's.
  // While a pushed screen is on top, the segments name it, so the title keeps the last tab's.
  const navigation = useNavigation();
  const segments = useSegments();
  const tab = segments[1] === "(tabs)" ? segments[2] : undefined;
  useEffect(() => {
    if (isTab(tab)) navigation.setOptions({ title: TABS[tab] });
  }, [navigation, tab]);
  // The floating bar follows the route. While a pushed screen is on top it stays on the last tab
  // shown, however that tab was opened (the bar, Quick Access, a link).
  const [last, setLast] = useState<Tab>("(today)");
  if (isTab(tab) && tab !== last) setLast(tab);
  const current: Tab = isTab(tab) ? tab : last;

  const tabs = (
    <NativeTabs
      hidden={USES_FLOATING_TAB_BAR}
      tintColor={colors.tint}
      iconColor={{ default: colors.secondaryLabel, selected: colors.tint }}
      labelStyle={{ default: { fontSize: 10, fontWeight: "500", color: colors.secondaryLabel }, selected: { fontSize: 10, fontWeight: "600", color: colors.tint } }}
      backgroundColor={colors.tabBarBg}
      blurEffect="systemChromeMaterial"
      badgeBackgroundColor={colors.badge}
      // Android's Material bar shows only the selected tab's label with five tabs; every tab is labelled.
      labelVisibilityMode="labeled"
      // iOS 26: Apple's own floating bar shrinks away while scrolling down into content, as the Android one does.
      minimizeBehavior="onScrollDown"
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
  if (!USES_FLOATING_TAB_BAR) return tabs;

  const selected = Math.max(0, FLOATING.findIndex(item => item.key === current));
  return (
    <TabBarScrollProvider>
      <View style={styles.fill}>
        {tabs}
        <FloatingTabBar
          blurTarget={glassTargetRef(current)}
          tabs={FLOATING.map(item => (item.key === "inbox" ? { ...item, badge } : item))}
          selected={selected}
          onSelect={index => {
            const target = FLOATING[index];
            if (target) router.navigate(target.href);
          }}
        />
      </View>
    </TabBarScrollProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
