import { classifyDue } from "@estateos/shared/tasks";
import { useSegments } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useInboxCounts } from "@/api/queries";
import { useTasks } from "@/api/tasks";
import { AppTabBar, TAB_BAR_HEIGHT, type TabSpec } from "@/components/navigation/app-tab-bar";
import { QuickActions } from "@/components/navigation/quick-actions";
import { useActiveCompany } from "@/features/company/active-company";

/**
 * The tabs, with the app's own animated tab bar (docs/mobile/DESIGN_GUIDE.md, "App-wide"). Inbox
 * shows the unread count and Tasks the overdue count. The floating + shows on the tabs' own
 * screens, not over a lead or conversation opened from them.
 */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const { company } = useActiveCompany();
  const unread = useInboxCounts(company.id).data?.UNREAD ?? 0;
  const overdue = useTasks(company.id, data => data.tasks.filter(task => classifyDue(task.dueAt, new Date()) === "OVERDUE").length).data ?? 0;
  const tabs: Record<string, TabSpec> = {
    index: { label: "Dashboard", icon: "dashboard" },
    leads: { label: "Leads", icon: "leads" },
    inbox: { label: "Inbox", icon: "inbox", badge: unread },
    tasks: { label: "Tasks", icon: "tasks", badge: overdue },
    account: { label: "Account", icon: "account" },
  };
  // ["(app)", "(tabs)", "leads", "[leadId]"]: a detail screen inside a tab.
  const detail = segments.length > 3;
  return (
    <View style={{ flex: 1 }}>
      <Tabs screenOptions={{ headerShown: false, tabBarHideOnKeyboard: true }} tabBar={props => <AppTabBar {...props} tabs={tabs} />}>
        <Tabs.Screen name="index" options={{ title: "Dashboard" }} />
        <Tabs.Screen name="leads" options={{ title: "Leads" }} />
        <Tabs.Screen name="inbox" options={{ title: "Inbox" }} />
        <Tabs.Screen name="tasks" options={{ title: "Tasks" }} />
        <Tabs.Screen name="account" options={{ title: "Account" }} />
      </Tabs>
      {detail ? null : <QuickActions bottomOffset={TAB_BAR_HEIGHT + Math.max(insets.bottom, 8) + 14} />}
    </View>
  );
}
