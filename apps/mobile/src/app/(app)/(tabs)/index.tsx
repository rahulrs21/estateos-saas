import { type MobileLeadSummary } from "@estateos/shared/mobile";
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
import { Gradient } from "@/design/gradient";
import { Icon, type IconName } from "@/design/icon";
import { CountUp, PressScale, PulseDot, Reveal } from "@/design/motion";
import { Skeleton } from "@/design/skeleton";
import { OfflineBanner } from "@/design/states";
import { Text } from "@/design/text";
import { elevation, useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { HomeHero } from "@/features/home/home-hero";
import { StatTile } from "@/features/home/stat-tile";
import { usePush } from "@/features/push/push-provider";
import { StagePill } from "@/features/leads/lead-badges";
import { compactTime } from "@/lib/dates";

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
  const { company } = useActiveCompany();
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
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#ffffff" colors={[colors.primary]} progressViewOffset={insets.top} />}
      >
        <HomeHero topInset={insets.top} unread={unreadNotifications} overlap={TODAY_OVERLAP} />

        <View style={styles.body}>
          <Reveal order={2} style={styles.todayWrap}>
            <View style={[styles.today, { backgroundColor: colors.card, borderColor: materials.glassBorder }, elevation(theme, 3)]}>
              <View style={styles.todayHeading}>
                <Text variant="footnote" weight="800" tone="muted" style={styles.caps}>Today</Text>
                <View style={styles.live}><PulseDot color={colors.primary} size={6} /><Text variant="caption" weight="700" tone="primary">Live</Text></View>
              </View>
              <View style={styles.todayRow}>
                <TodayMetric label="Unread" icon="inbox" colors={["#60a5fa", "#2563eb"]} value={valueOf(inbox, counts => counts.UNREAD)} onPress={() => router.navigate("/inbox")} />
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <TodayMetric label="Assigned to you" icon="personBadge" colors={["#a78bfa", "#7c3aed"]} value={valueOf(inbox, counts => counts.MINE)} onPress={() => router.navigate("/inbox")} />
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <TodayMetric label="Open tasks" icon="tasks" colors={["#fbbf24", "#d97706"]} value={valueOf(tasks, count => count)} onPress={() => router.navigate("/tasks")} />
              </View>
            </View>
          </Reveal>

          <OfflineBanner />

          {(push.permission === "undetermined" || push.permission === "denied") && !pushDismissed ? (
            <Reveal order={3}>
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
            </Reveal>
          ) : null}

          <Reveal order={4} style={styles.actions}>
            {QUICK_ACTIONS.map(action => <QuickAction key={action.label} {...action} />)}
          </Reveal>

          <Reveal order={5}>
            <Section title="Leads">
              <View style={styles.grid}>
                <StatTile label="New leads today" icon="leads" tone="teal" value={valueOf(newToday, count => count)} onPress={() => openLeads("today")} accessibilityHint="Opens today's new leads" />
                <StatTile label="Overdue follow-ups" icon="clock" tone="rose" value={valueOf(overdue, count => count)} alert onPress={() => openLeads("overdue")} accessibilityHint="Opens leads with an overdue follow-up" />
              </View>
            </Section>
          </Reveal>

          <Reveal order={6}>
            <Section title="Recent leads" action={recentLeads.length ? { label: "See all", onPress: () => router.navigate("/leads") } : undefined}>
              <View style={[styles.recentShadow, elevation(theme, 1)]}>
                <View style={[styles.recent, { backgroundColor: colors.card, borderColor: materials.glassBorder }]}>
                  {recent.isPending ? (
                    Array.from({ length: 3 }, (_, index) => (
                      <View key={index} style={styles.recentRow}><Skeleton width={44} height={44} rounded={22} /><View style={styles.recentText}><Skeleton width="60%" height={14} /><Skeleton width="35%" height={12} /></View></View>
                    ))
                  ) : recentLeads.length ? recentLeads.map((lead, index) => (
                    <Reveal key={lead.id} order={7 + index}>
                      <RecentLead lead={lead} now={now} first={index === 0} />
                    </Reveal>
                  )) : (
                    <View style={styles.emptyRecent}>
                      <Text tone="muted" align="center">No leads yet. New enquiries from your website, ads and team appear here.</Text>
                      <Button title="Add a lead" icon="plus" block={false} onPress={() => router.push("/lead-form")} />
                    </View>
                  )}
                </View>
              </View>
            </Section>
          </Reveal>

          {failure ? (
            <View style={styles.failure}>
              <Text variant="footnote" tone="destructive">{failure instanceof ApiError ? failure.message : "Some numbers did not load."}</Text>
              <Button title="Try again" variant="secondary" block={false} onPress={refresh} />
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function TodayMetric({ label, icon, colors: tint, value, onPress }: { label: string; icon: IconName; colors: readonly [string, string]; value: number | null | undefined; onPress?: () => void }) {
  const spoken = value === undefined ? `${label}, loading` : value === null ? `${label}, unavailable` : `${label}, ${value}`;
  return (
    <PressScale accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={spoken} disabled={!onPress} onPress={onPress} style={styles.metric}>
      <Gradient colors={tint} style={styles.metricIcon}><Icon name={icon} size={16} color="#ffffff" /></Gradient>
      {value === undefined ? <Skeleton width={40} height={30} /> : value === null ? (
        <Text variant="title1" weight="800" maxFontSizeMultiplier={1.3}>–</Text>
      ) : (
        <CountUp value={value} variant="title1" weight="800" maxFontSizeMultiplier={1.3} />
      )}
      <Text variant="caption" weight="600" tone="muted" numberOfLines={2} align="center">{label}</Text>
    </PressScale>
  );
}

/** Home's shortcuts: a colour each, so they are easy to find at a glance. */
const QUICK_ACTIONS: { icon: IconName; label: string; colors: readonly [string, string]; onPress: () => void }[] = [
  { icon: "plus", label: "New lead", colors: ["#2dd4bf", "#0d9488"], onPress: () => router.push("/lead-form") },
  { icon: "sparkles", label: "Ask AI", colors: ["#a78bfa", "#6d28d9"], onPress: () => router.push("/copilot") },
  { icon: "leads", label: "Leads", colors: ["#60a5fa", "#1d4ed8"], onPress: () => router.navigate("/leads") },
  { icon: "inbox", label: "Inbox", colors: ["#fbbf24", "#d97706"], onPress: () => router.navigate("/inbox") },
];

function QuickAction({ icon, label, colors: tint, onPress }: (typeof QUICK_ACTIONS)[number]) {
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.92} style={styles.quick}>
      <Gradient colors={tint} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.quickIcon}>
        <Icon name={icon} size={24} color="#ffffff" />
      </Gradient>
      <Text variant="footnote" weight="700" numberOfLines={1}>{label}</Text>
    </PressScale>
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
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${lead.name}, ${lead.stage}, ${lead.interest ?? ""}`}
      onPress={() => router.navigate({ pathname: "/leads/[leadId]", params: { leadId: lead.id } })}
      scaleTo={0.98}
      style={[styles.recentRow, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
    >
      <Avatar name={lead.name} size={44} />
      <View style={styles.recentText}>
        <Text weight="700" numberOfLines={1}>{lead.name}</Text>
        <Text variant="footnote" tone="muted" numberOfLines={1}>{lead.interest ?? lead.phone ?? lead.email ?? "No details yet"}</Text>
      </View>
      <View style={styles.recentMeta}>
        <StagePill status={lead.status} name={lead.stage} />
        <Text variant="caption" tone="muted">{compactTime(lead.createdAt, now)}</Text>
      </View>
    </PressScale>
  );
}

const TODAY_OVERLAP = 64;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing[12] },
  body: { paddingHorizontal: spacing[4], gap: spacing[6] },
  todayWrap: { marginTop: -TODAY_OVERLAP },
  today: { borderRadius: 26, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, padding: spacing[4], gap: spacing[3] },
  todayHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  live: { flexDirection: "row", alignItems: "center", gap: 6 },
  caps: { textTransform: "uppercase", letterSpacing: 0.9, fontSize: 12 },
  todayRow: { flexDirection: "row", alignItems: "stretch" },
  metric: { flex: 1, alignItems: "center", gap: spacing[1], minHeight: 96, justifyContent: "center", paddingVertical: spacing[1] },
  metricIcon: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: 2 },
  divider: { width: StyleSheet.hairlineWidth, marginVertical: spacing[3] },
  pushCard: { padding: spacing[4], gap: spacing[3] },
  pushRow: { flexDirection: "row", gap: spacing[3], alignItems: "flex-start" },
  pushIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pushText: { flex: 1, gap: 2 },
  pushActions: { flexDirection: "row", gap: spacing[2], alignItems: "center" },
  actions: { flexDirection: "row", justifyContent: "space-between" },
  quick: { flex: 1, alignItems: "center", gap: spacing[2] },
  quickIcon: { width: 60, height: 60, borderRadius: 22, borderCurve: "continuous", alignItems: "center", justifyContent: "center", overflow: "hidden", shadowColor: "#000000", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  section: { gap: spacing[3] },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing[1] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3] },
  recentShadow: { borderRadius: 24 },
  recent: { borderRadius: 24, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  recentRow: { flexDirection: "row", alignItems: "center", gap: spacing[3], paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  recentText: { flex: 1, gap: 2, minWidth: 0 },
  recentMeta: { alignItems: "flex-end", gap: 4 },
  emptyRecent: { padding: spacing[5], gap: spacing[3], alignItems: "center" },
  failure: { gap: spacing[2], alignItems: "flex-start" },
});
