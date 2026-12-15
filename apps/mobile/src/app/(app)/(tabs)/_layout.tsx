import { classifyDue } from "@estateos/shared/tasks";
import { useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useInboxCounts } from "@/api/queries";
import { useTasks } from "@/api/tasks";
import { QuickActions } from "@/components/navigation/quick-actions";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";

/** The native tab bar's height above the safe area (UITabBar; Material 3 navigation bar). */
const TAB_BAR_HEIGHT = Platform.OS === "ios" ? 56 : 80;

/**
 * The platform's own tab bar (UITabBar with Liquid Glass on iOS 26, the Material navigation bar on
 * Android): tab switches happen all day, so they get the platform's behaviour and no custom motion
 * (Emil Kowalski's animate-expo standard). Inbox shows the unread count and Tasks the overdue count.
 * The floating + shows on the tabs' own screens, not over a lead or conversation opened from them.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const { company } = useActiveCompany();
  const unread = useInboxCounts(company.id).data?.UNREAD ?? 0;
  const overdue = useTasks(company.id, data => data.tasks.filter(task => classifyDue(task.dueAt, new Date()) === "OVERDUE").length).data ?? 0;
  // ["(app)", "(tabs)", "leads", "[leadId]"]: a detail screen inside a tab.
  const detail = segments.length > 3;
  return (
    <View style={{ flex: 1 }}>
      <NativeTabs tintColor={colors.primary} iconColor={{ default: colors.mutedForeground, selected: colors.primary }} backgroundColor={colors.card}>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Dashboard</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "square.grid.2x2", selected: "square.grid.2x2.fill" }} md="dashboard" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="leads">
          <NativeTabs.Trigger.Label>Leads</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "person.2", selected: "person.2.fill" }} md="group" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="inbox">
          <NativeTabs.Trigger.Label>Inbox</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "tray", selected: "tray.fill" }} md="inbox" />
          <NativeTabs.Trigger.Badge hidden={unread === 0}>{unread > 99 ? "99+" : String(unread)}</NativeTabs.Trigger.Badge>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="tasks">
          <NativeTabs.Trigger.Label>Tasks</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "checklist", selected: "checklist" }} md="checklist" />
          <NativeTabs.Trigger.Badge hidden={overdue === 0}>{overdue > 99 ? "99+" : String(overdue)}</NativeTabs.Trigger.Badge>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="account">
          <NativeTabs.Trigger.Label>Account</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} md="account_circle" />
        </NativeTabs.Trigger>
      </NativeTabs>
      {detail ? null : <QuickActions bottomOffset={TAB_BAR_HEIGHT + insets.bottom + 14} />}
    </View>
  );
}
