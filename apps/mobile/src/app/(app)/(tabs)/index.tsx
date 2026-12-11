import { companyRoleLabels, type MobileLeadSummary } from "@estateos/shared/mobile";
import { spacing } from "@estateos/shared/tokens";
import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { NO_LEAD_FILTERS, useLeadCount, useLeadList } from "@/api/leads";
import { useNotifications } from "@/api/notifications";
import { useInboxCounts, useTaskCount } from "@/api/queries";
import { Avatar } from "@/design/avatar";
import { Button } from "@/design/button";
import { GlassSurface } from "@/design/glass";
import { Aurora, Gradient } from "@/design/gradient";
import { Icon, type IconName } from "@/design/icon";
import { Skeleton } from "@/design/skeleton";
import { OfflineBanner } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { usePush } from "@/features/push/push-provider";
import { StatTile } from "@/features/home/stat-tile";
import { StagePill } from "@/features/leads/lead-badges";
import { compactTime } from "@/lib/dates";
import { dubaiDayLabel, firstName, greeting } from "@/lib/greeting";

const NEW_TODAY = { ...NO_LEAD_FILTERS, createdToday: true };
const OVERDUE = { ...NO_LEAD_FILTERS, overdue: true };

/** Opens the Leads tab with one filter on; `at` makes a repeat tap apply it again. */
function openLeads(filter: "today" | "overdue") {
  router.navigate({ pathname: "/leads", params: { filter, at: String(Date.now()) } });
}

export default function HomeScreen() {
  const theme = useTheme();
  const { colors, materials } = theme;
  const insets = useSafeAreaInsets();
  const { company, me } = useActiveCompany();
  const inbox = useInboxCounts(company.id);
  const tasks = useTaskCount(company.id);
  const newToday = useLeadCount(company.id, NEW_TODAY);
  const overdue = useLeadCount(company.id, OVERDUE);
  const recent = useLeadList(company.id, NO_LEAD_FILTERS);
  const notifications = useNotifications(company.id);
  const push = usePush();
  const [pushDismissed, setPushDismissed] = useState(false);
  const unreadNotifications = notifications.data?.unread ?? 0;
  const [refreshing, setRefreshing] = useState(false);

  const name = firstName(me.user.displayName);
  const failure = [inbox.error, tasks.error, newToday.error, overdue.error].find(error => error && !(error instanceof ApiError && error.code === "NETWORK_ERROR"));
  const valueOf = <T,>(query: { data: T | undefined; isError: boolean }, pick: (data: T) => number) =>
    query.data !== undefined ? pick(query.data) : query.isError ? null : undefined;
  const recentLeads = useMemo(() => recent.data?.pages[0]?.leads.slice(0, 5) ?? [], [recent.data]);
  const now = useMemo(() => new Date(recent.dataUpdatedAt), [recent.dataUpdatedAt]);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([inbox.refetch(), tasks.refetch(), newToday.refetch(), overdue.refetch(), recent.refetch()]);
    setRefreshing(false);
  }

  return (
    <View style={[styles.screen, { backgroundColor: materials.canvas }]}>
      <Aurora colors={materials.aurora} height={380} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing[3] }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} progressViewOffset={insets.top} />}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="footnote" weight="600" tone="muted">{dubaiDayLabel()}</Text>
            <Text variant="largeTitle" accessibilityRole="header">{name ? `${greeting()},\n${name}` : greeting()}</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : "Notifications"}
              onPress={() => router.push("/notifications")}
              hitSlop={8}
            >
              <GlassSurface radius={22} weight="strong" raised={false} style={styles.bell}>
                <Icon name="bell" size={20} color={colors.foreground} />
              </GlassSurface>
              {unreadNotifications ? (
                <View style={[styles.bellBadge, { backgroundColor: colors.destructive, borderColor: materials.canvas }]}>
                  <Text variant="caption" weight="800" style={styles.bellBadgeText}>{unreadNotifications > 99 ? "99+" : unreadNotifications}</Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={() => router.navigate("/account")} hitSlop={8}>
              <Avatar name={me.user.displayName?.trim() || me.user.email} size={44} />
            </Pressable>
          </View>
        </View>

        <Pressable
          accessibilityRole={me.companies.length > 1 ? "button" : undefined}
          accessibilityLabel={`${company.name}, ${companyRoleLabels[company.role]}`}
          accessibilityHint={me.companies.length > 1 ? "Switches company" : undefined}
          disabled={me.companies.length < 2}
          onPress={() => router.push("/switch-company")}
          style={styles.companyPill}
        >
          <GlassSurface radius={999} weight="strong" style={styles.companyPillInner} raised={false}>
            <Icon name="building" size={15} color={colors.primary} />
            <Text variant="footnote" weight="700" numberOfLines={1}>{company.name}</Text>
            <Text variant="footnote" tone="muted">· {companyRoleLabels[company.role]}</Text>
            {me.companies.length > 1 ? <Icon name="chevronDown" size={13} color={colors.mutedForeground} /> : null}
          </GlassSurface>
        </Pressable>

        <OfflineBanner />

        {(push.permission === "undetermined" || push.permission === "denied") && !pushDismissed ? (
          <GlassSurface weight="strong" style={styles.pushCard}>
            <View style={styles.pushRow}>
              <Gradient colors={materials.brand} style={styles.pushIcon}><Icon name="bell" size={20} color={materials.brandText} /></Gradient>
              <View style={styles.pushText}>
                <Text weight="800">Get notified on this phone</Text>
                <Text variant="footnote" tone="muted">
                  {push.permission === "denied"
                    ? "Notifications are off for EstateOS. Turn them on in your phone's Settings to hear about new leads and messages."
                    : "Hear about new leads, assignments and messages as they happen. Notifications show no customer details."}
                </Text>
              </View>
            </View>
            <View style={styles.pushActions}>
              {push.permission === "undetermined" ? <Button title="Turn on" icon="bell" block={false} onPress={() => { void push.enable(); }} /> : null}
              <Button title="Not now" variant="plain" block={false} onPress={() => setPushDismissed(true)} />
            </View>
          </GlassSurface>
        ) : null}

        <GlassSurface style={styles.today} weight="strong">
          <Text variant="footnote" weight="700" tone="muted" style={styles.caps}>Today</Text>
          <View style={styles.todayRow}>
            <TodayMetric label="Unread" value={valueOf(inbox, counts => counts.UNREAD)} tone="blue" onPress={() => router.navigate("/inbox")} />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <TodayMetric label="Assigned to you" value={valueOf(inbox, counts => counts.MINE)} tone="violet" onPress={() => router.navigate("/inbox")} />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <TodayMetric label="Open tasks" value={valueOf(tasks, count => count)} tone="amber" onPress={() => router.navigate("/tasks")} />
          </View>
        </GlassSurface>

        <View style={styles.actions}>
          <QuickAction icon="plus" label="New lead" onPress={() => router.push("/lead-form")} />
          <QuickAction icon="sparkles" label="Ask AI" onPress={() => router.push("/copilot")} />
          <QuickAction icon="leads" label="Leads" onPress={() => router.navigate("/leads")} />
          <QuickAction icon="inbox" label="Inbox" onPress={() => router.navigate("/inbox")} />
        </View>

        <Section title="Leads">
          <View style={styles.grid}>
            <StatTile label="New leads today" icon="leads" tone="teal" value={valueOf(newToday, count => count)} onPress={() => openLeads("today")} accessibilityHint="Opens today's new leads" />
            <StatTile label="Overdue follow-ups" icon="clock" tone="rose" value={valueOf(overdue, count => count)} onPress={() => openLeads("overdue")} accessibilityHint="Opens leads with an overdue follow-up" />
          </View>
        </Section>

        <Section title="Recent leads" action={recentLeads.length ? { label: "See all", onPress: () => router.navigate("/leads") } : undefined}>
          <GlassSurface style={styles.recent} weight="strong">
            {recent.isPending ? (
              Array.from({ length: 3 }, (_, index) => (
                <View key={index} style={styles.recentRow}><Skeleton width={40} height={40} rounded={20} /><View style={styles.recentText}><Skeleton width="60%" height={14} /><Skeleton width="35%" height={12} /></View></View>
              ))
            ) : recentLeads.length ? recentLeads.map((lead, index) => (
              <RecentLead key={lead.id} lead={lead} now={now} first={index === 0} />
            )) : (
              <View style={styles.emptyRecent}>
                <Text tone="muted" align="center">No leads yet. New enquiries from your website, ads and team appear here.</Text>
                <Button title="Add a lead" icon="plus" block={false} onPress={() => router.push("/lead-form")} />
              </View>
            )}
          </GlassSurface>
        </Section>

        {failure ? (
          <View style={styles.failure}>
            <Text variant="footnote" tone="destructive">{failure instanceof ApiError ? failure.message : "Some numbers did not load."}</Text>
            <Button title="Try again" variant="secondary" block={false} onPress={refresh} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function TodayMetric({ label, value, tone, onPress }: { label: string; value: number | null | undefined; tone: "blue" | "violet" | "amber"; onPress?: () => void }) {
  const { tiles } = useTheme();
  const spoken = value === undefined ? `${label}, loading` : value === null ? `${label}, unavailable` : `${label}, ${value}`;
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={spoken} disabled={!onPress} onPress={onPress} style={styles.metric}>
      {value === undefined ? <Skeleton width={40} height={30} /> : (
        <Text variant="title1" weight="800" style={{ color: tiles[tone].fg }} maxFontSizeMultiplier={1.3}>{value === null ? "–" : value.toLocaleString("en-US")}</Text>
      )}
      <Text variant="caption" tone="muted" numberOfLines={2} align="center">{label}</Text>
    </Pressable>
  );
}

function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { materials } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.quick, pressed ? styles.pressed : null]}>
      <GlassSurface style={styles.quickInner} weight="strong">
        <Gradient colors={materials.brand} style={styles.quickIcon}>
          <Icon name={icon} size={20} color={materials.brandText} />
        </Gradient>
        <Text variant="footnote" weight="700" numberOfLines={1}>{label}</Text>
      </GlassSurface>
    </Pressable>
  );
}

function Section({ title, action, children }: { title: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <Text variant="title3" weight="800" accessibilityRole="header">{title}</Text>
        {action ? (
          <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} hitSlop={10}>
            <Text tone="primary" weight="700">{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function RecentLead({ lead, now, first }: { lead: MobileLeadSummary; now: Date; first: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${lead.name}, ${lead.stage}, ${lead.interest ?? ""}`}
      onPress={() => router.navigate({ pathname: "/leads/[leadId]", params: { leadId: lead.id } })}
      style={({ pressed }) => [styles.recentRow, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, pressed ? { backgroundColor: colors.muted } : null]}
    >
      <Avatar name={lead.name} size={40} />
      <View style={styles.recentText}>
        <Text weight="700" numberOfLines={1}>{lead.name}</Text>
        <Text variant="footnote" tone="muted" numberOfLines={1}>{lead.interest ?? lead.phone ?? lead.email ?? "No details yet"}</Text>
      </View>
      <View style={styles.recentMeta}>
        <StagePill status={lead.status} name={lead.stage} />
        <Text variant="caption" tone="muted">{compactTime(lead.createdAt, now)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing[4], paddingBottom: spacing[12], gap: spacing[5] },
  header: { flexDirection: "row", alignItems: "flex-start", gap: spacing[3], paddingHorizontal: spacing[1], paddingTop: spacing[2] },
  headerText: { flex: 1, gap: spacing[1] },
  headerActions: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  bell: { width: 44, height: 44, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  bellBadge: { position: "absolute", top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  bellBadgeText: { color: "#ffffff", fontSize: 10, lineHeight: 13 },
  pushCard: { padding: spacing[4], gap: spacing[3] },
  pushRow: { flexDirection: "row", gap: spacing[3], alignItems: "flex-start" },
  pushIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pushText: { flex: 1, gap: 2 },
  pushActions: { flexDirection: "row", gap: spacing[2], alignItems: "center" },
  companyPill: { alignSelf: "flex-start", marginTop: -spacing[2] },
  companyPillInner: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[3] + 2, paddingVertical: spacing[2], overflow: "hidden" },
  caps: { textTransform: "uppercase", letterSpacing: 0.8, fontSize: 12 },
  today: { padding: spacing[4], gap: spacing[3] },
  todayRow: { flexDirection: "row", alignItems: "center" },
  metric: { flex: 1, alignItems: "center", gap: 2, minHeight: 64, justifyContent: "center" },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: "stretch", marginVertical: spacing[2] },
  actions: { flexDirection: "row", gap: spacing[3] },
  quick: { flex: 1 },
  quickInner: { alignItems: "center", gap: spacing[2], paddingVertical: spacing[4], paddingHorizontal: spacing[2] },
  quickIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  section: { gap: spacing[3] },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing[1] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3] },
  recent: { overflow: "hidden" },
  recentRow: { flexDirection: "row", alignItems: "center", gap: spacing[3], paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  recentText: { flex: 1, gap: 2, minWidth: 0 },
  recentMeta: { alignItems: "flex-end", gap: 4 },
  emptyRecent: { padding: spacing[5], gap: spacing[3], alignItems: "center" },
  failure: { gap: spacing[2], alignItems: "flex-start" },
});
