import { companyRoleLabels, type MobileDashboardRange, type MobileLeadSummary } from "@estateos/shared/mobile";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Extrapolation,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { BottomSheetModal } from "@gorhom/bottom-sheet";

import { useDashboard } from "@/api/dashboard";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { useNotifications } from "@/api/notifications";
import { PressableScale, Reveal, Shimmer } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { Avatar } from "@/design/avatar";
import { BrandMark } from "@/design/brand-mark";
import { Button } from "@/design/button";
import { Gradient } from "@/design/gradient";
import { Icon, type IconName } from "@/design/icon";
import { BlurView } from "@/design/native-visuals";
import { OfflineBanner } from "@/design/states";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { ActivityCard } from "@/features/dashboard/activity-card";
import { HeroBanner } from "@/features/dashboard/hero-banner";
import { KpiCard } from "@/features/dashboard/kpi-card";
import { PerformanceCard } from "@/features/dashboard/performance-card";
import { PeriodSheet } from "@/features/dashboard/period-sheet";
import { changeText } from "@/features/dashboard/ranges";
import { SourcesCard } from "@/features/dashboard/sources-card";
import { StagePill } from "@/features/leads/lead-badges";
import { usePush } from "@/features/push/push-provider";
import { compactTime } from "@/lib/dates";
import { firstName, greeting } from "@/lib/greeting";
import { cn } from "@/lib/utils";

/** Past this scroll, the hero has gone and the compact bar takes over. */
const COLLAPSE_AT = 220;

/**
 * The dashboard, as on the web (src/modules/dashboard): a greeting over the photo slideshow, the
 * headline figures, lead performance, lead sources, recent activity and recent leads. The hero
 * gives way to a compact blurred bar on scroll; pulling down refreshes with the EstateOS mark spinning.
 */
export default function DashboardScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { company, me } = useActiveCompany();
  const [range, setRange] = useState<MobileDashboardRange>("30d");
  const dashboard = useDashboard(company.id, range);
  const recent = useLeadList(company.id, NO_LEAD_FILTERS);
  const notifications = useNotifications(company.id);
  const push = usePush();
  const [pushDismissed, setPushDismissed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const periodSheet = useRef<BottomSheetModal>(null);
  const scrollY = useSharedValue(0);

  const unread = notifications.data?.unread ?? 0;
  const name = firstName(me.user.displayName);
  const data = dashboard.data;
  const recentLeads = useMemo(() => recent.data?.pages[0]?.leads.slice(0, 5) ?? [], [recent.data]);
  const now = useMemo(() => new Date(recent.dataUpdatedAt), [recent.dataUpdatedAt]);

  const onScroll = useAnimatedScrollHandler(event => { scrollY.set(event.contentOffset.y); });
  useAnimatedReaction(() => scrollY.get() > COLLAPSE_AT - 40, (now, before) => { if (now !== before) scheduleOnRN(setCollapsed, now); });
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [COLLAPSE_AT - 60, COLLAPSE_AT], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.get(), [COLLAPSE_AT - 60, COLLAPSE_AT], [-8, 0], Extrapolation.CLAMP) }],
  }));

  async function refresh() {
    setRefreshing(true);
    await Promise.all([dashboard.refetch(), recent.refetch(), notifications.refetch()]);
    setRefreshing(false);
  }

  const leads = data?.leads.status === "ok" ? data.leads.data : null;
  const tasks = data?.tasks.status === "ok" ? data.tasks.data : null;
  const pipeline = data?.pipeline.status === "ok" ? data.pipeline.data : null;
  const valueOf = (section: { status: "ok" | "error" } | undefined, pick: () => number) => (!section ? undefined : section.status === "ok" ? pick() : null);
  const versus = data?.versus ?? "previous period";

  const actions = (tone: "light" | "theme") => (
    <View className="flex-row items-center gap-2">
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={unread ? `Notifications, ${unread} unread` : "Notifications"}
        hitSlop={8}
        onPress={() => router.push("/notifications")}
        className={cn("h-10 w-10 items-center justify-center rounded-full", tone === "light" ? "border border-white/25 bg-white/15" : "border border-border bg-card")}
      >
        <Icon name="bell" size={18} color={tone === "light" ? "#ffffff" : theme.colors.foreground} />
        {unread ? (
          <View className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-destructive px-1">
            <Text className="text-[10px] font-bold text-background" maxFontSizeMultiplier={1.2}>{unread > 99 ? "99+" : unread}</Text>
          </View>
        ) : null}
      </PressableScale>
      <PressableScale accessibilityRole="button" accessibilityLabel="Account" hitSlop={8} onPress={() => router.navigate("/account")}>
        <Avatar name={me.user.displayName?.trim() || me.user.email} size={40} />
      </PressableScale>
    </View>
  );

  const titleBlock = (tone: "light" | "theme") => (
    <PressableScale
      accessibilityRole={me.companies.length > 1 ? "button" : undefined}
      accessibilityLabel={`Dashboard, ${company.name}, ${companyRoleLabels[company.role]}`}
      accessibilityHint={me.companies.length > 1 ? "Switches company" : undefined}
      disabled={me.companies.length < 2}
      haptic={me.companies.length > 1}
      onPress={() => router.push("/switch-company")}
      className="flex-1 flex-row items-center gap-3"
    >
      <SpinningMark spinning={refreshing} tone={tone} />
      <View className="flex-1">
        <Text className={cn("text-base font-bold", tone === "light" ? "text-white" : "text-foreground")} numberOfLines={1}>Dashboard</Text>
        <Text className={cn("text-xs", tone === "light" ? "text-white/80" : "text-muted-foreground")} numberOfLines={1}>
          {company.name} · {companyRoleLabels[company.role]}{me.companies.length > 1 ? "  ▾" : ""}
        </Text>
      </View>
    </PressableScale>
  );

  return (
    <View className="flex-1 bg-background">
      {focused ? <StatusBar style={collapsed ? (theme.scheme === "dark" ? "light" : "dark") : "light"} /> : null}
      <Animated.ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: 112 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#ffffff" colors={[theme.colors.primary]} progressViewOffset={insets.top + 8} />}
      >
        <HeroBanner
          greeting={name ? `${greeting()}, ${name}!` : `${greeting()}!`}
          range={range}
          onPressRange={() => periodSheet.current?.present()}
          topInset={insets.top}
          top={<View className="flex-row items-center gap-3">{titleBlock("light")}{actions("light")}</View>}
        />

        <View className="gap-3 px-4 pt-4">
          <OfflineBanner />

          {(push.permission === "undetermined" || push.permission === "denied") && !pushDismissed ? (
            <Reveal order={0}>
              <View className="gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm shadow-black/5">
                <View className="flex-row items-start gap-3">
                  <Gradient colors={theme.materials.brand} style={styles.pushIcon}><Icon name="bell" size={20} color={theme.materials.brandText} /></Gradient>
                  <View className="flex-1 gap-0.5">
                    <Text className="font-bold">Get notified on this phone</Text>
                    <Text className="text-sm text-muted-foreground">
                      {push.permission === "denied"
                        ? "Notifications are off for EstateOS. Turn them on in your phone's Settings to hear about new leads and messages."
                        : "Hear about new leads, assignments and messages as they happen. Notifications show no customer details."}
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-2">
                  {push.permission === "undetermined" ? <Button title="Turn on" icon="bell" block={false} onPress={() => { void push.enable(); }} /> : null}
                  <Button title="Not now" variant="plain" block={false} onPress={() => setPushDismissed(true)} />
                </View>
              </View>
            </Reveal>
          ) : null}

          <View className="flex-row flex-wrap gap-3">
            <KpiCard
              order={1}
              icon="leads"
              tone="teal"
              label="New leads"
              value={valueOf(data?.leads, () => leads?.total ?? 0)}
              note={leads ? changeText(leads.change?.leads ?? null, versus) : null}
              onPress={() => router.navigate({ pathname: "/leads", params: { filter: "today", at: String(Date.now()) } })}
            />
            <KpiCard
              order={2}
              icon="checkCircle"
              tone="green"
              label="Won"
              value={valueOf(data?.leads, () => leads?.won ?? 0)}
              note={leads ? changeText(leads.change?.won ?? null, versus) : null}
              progress={leads ? { value: leads.wonPercent / 100, label: `${leads.wonPercent}% won` } : null}
            />
            <KpiCard
              order={3}
              icon="tasks"
              tone="blue"
              label="Tasks due in 7 days"
              value={valueOf(data?.tasks, () => tasks?.dueNext7Days ?? 0)}
              note={tasks ? (tasks.overdue ? { text: `${tasks.overdue} overdue`, tone: "alert" } : { text: "Nothing overdue", tone: "up" }) : null}
              progress={tasks && tasks.overdue + tasks.dueNext7Days ? { value: tasks.overdue / (tasks.overdue + tasks.dueNext7Days), label: `${tasks.overdue} of ${tasks.overdue + tasks.dueNext7Days} late`, tone: "rose" } : null}
              onPress={() => router.navigate("/tasks")}
            />
            <KpiCard
              order={4}
              icon="money"
              tone="amber"
              label="In negotiation"
              value={valueOf(data?.pipeline, () => pipeline?.negotiation ?? 0)}
              note={pipeline ? { text: "Open leads at this stage now", tone: "neutral" } : null}
              progress={pipeline && pipeline.openLeads ? { value: pipeline.negotiation / pipeline.openLeads, label: `${((pipeline.negotiation / pipeline.openLeads) * 100).toFixed(1)}% of leads` } : null}
            />
          </View>

          <Reveal order={5} style={styles.actionsRow}>
            {QUICK_ACTIONS.map(action => <QuickAction key={action.label} {...action} />)}
          </Reveal>

          <PerformanceCard dashboard={data} range={range} onRange={setRange} loading={dashboard.isPlaceholderData || dashboard.isFetching && !refreshing} order={6} />
          <SourcesCard dashboard={data} order={7} />
          <ActivityCard dashboard={data} order={8} />

          <Reveal order={8}>
            <View className="gap-1 rounded-2xl border border-border bg-card py-2 shadow-sm shadow-black/5">
              <View className="flex-row items-center justify-between px-4 py-2">
                <Text className="text-base font-bold" accessibilityRole="header">Recent leads</Text>
                {recentLeads.length ? (
                  <PressableScale accessibilityRole="button" accessibilityLabel="See all leads" hitSlop={10} onPress={() => router.navigate("/leads")}>
                    <Text className="text-sm font-bold text-primary">See all</Text>
                  </PressableScale>
                ) : null}
              </View>
              {recent.isPending ? (
                [0, 1, 2].map(index => <View key={index} className="flex-row items-center gap-3 px-4 py-3"><Shimmer width={40} height={40} rounded={20} /><View className="flex-1 gap-2"><Shimmer height={12} width="60%" /><Shimmer height={10} width="35%" /></View></View>)
              ) : recentLeads.length ? recentLeads.map((lead, index) => <RecentLead key={lead.id} lead={lead} now={now} first={index === 0} />) : (
                <View className="items-center gap-3 p-5">
                  <Text className="text-center text-sm text-muted-foreground">No leads yet. New enquiries from your website, ads and team appear here.</Text>
                  <Button title="Add a lead" icon="plus" block={false} onPress={() => router.push("/lead-form")} />
                </View>
              )}
            </View>
          </Reveal>

          {dashboard.isError && !data ? (
            <View className="items-start gap-2">
              <Text className="text-sm text-destructive">The dashboard did not load. Pull down to try again.</Text>
            </View>
          ) : null}
        </View>
      </Animated.ScrollView>

      <PeriodSheet sheetRef={periodSheet} range={range} onSelect={setRange} />

      {/* The compact bar that replaces the hero on scroll, on blurred glass. */}
      <Animated.View pointerEvents={collapsed ? "auto" : "none"} style={[styles.bar, { paddingTop: insets.top }, barStyle]}>
        {BlurView ? <BlurView intensity={80} tint={theme.scheme === "dark" ? "systemChromeMaterialDark" : "systemChromeMaterialLight"} style={StyleSheet.absoluteFill} /> : null}
        <View className={cn("absolute inset-0 border-b border-border", BlurView ? "bg-background/60" : "bg-background")} />
        <View className="flex-row items-center gap-3 px-4 py-2">{titleBlock("theme")}{actions("theme")}</View>
      </Animated.View>
    </View>
  );
}

/** The EstateOS mark; it spins while the dashboard refreshes. */
function SpinningMark({ spinning, tone }: { spinning: boolean; tone: "light" | "theme" }) {
  const { materials } = useTheme();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!spinning) { cancelAnimation(turn); turn.set(withTiming(0, { duration: 200 })); return; }
    turn.set(0);
    turn.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [spinning, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return (
    <Animated.View style={style}>
      <BrandMark size={36} colors={tone === "light" ? ["rgba(255,255,255,0.28)", "rgba(255,255,255,0.1)"] : materials.brand} />
    </Animated.View>
  );
}

/** The dashboard's shortcuts: a colour each, so they are easy to find at a glance. */
const QUICK_ACTIONS: { icon: IconName; label: string; colors: readonly [string, string]; onPress: () => void }[] = [
  { icon: "plus", label: "New lead", colors: ["#2dd4bf", "#0d9488"], onPress: () => router.push("/lead-form") },
  { icon: "sparkles", label: "Ask AI", colors: ["#a78bfa", "#6d28d9"], onPress: () => router.push("/copilot") },
  { icon: "leads", label: "Leads", colors: ["#60a5fa", "#1d4ed8"], onPress: () => router.navigate("/leads") },
  { icon: "inbox", label: "Inbox", colors: ["#fbbf24", "#d97706"], onPress: () => router.navigate("/inbox") },
];

function QuickAction({ icon, label, colors, onPress }: (typeof QUICK_ACTIONS)[number]) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.92} className="flex-1 items-center gap-2 py-2">
      <Gradient colors={colors} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.quickIcon}>
        <Icon name={icon} size={22} color="#ffffff" />
      </Gradient>
      <Text className="text-xs font-bold" numberOfLines={1}>{label}</Text>
    </PressableScale>
  );
}

function RecentLead({ lead, now, first }: { lead: MobileLeadSummary; now: Date; first: boolean }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${lead.name}, ${lead.stage}, ${lead.interest ?? ""}`}
      onPress={() => router.navigate({ pathname: "/leads/[leadId]", params: { leadId: lead.id } })}
      scaleTo={0.98}
      className={cn("flex-row items-center gap-3 px-4 py-3", first ? null : "border-t border-border")}
    >
      <Avatar name={lead.name} size={40} />
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="font-semibold" numberOfLines={1}>{lead.name}</Text>
        <Text className="text-xs text-muted-foreground" numberOfLines={1}>{lead.interest ?? lead.phone ?? lead.email ?? "No details yet"}</Text>
      </View>
      <View className="items-end gap-1">
        <StagePill status={lead.status} name={lead.stage} />
        <Text className="text-xs text-muted-foreground">{compactTime(lead.createdAt, now)}</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  pushIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  actionsRow: { flexDirection: "row", justifyContent: "space-between" },
  quickIcon: { width: 56, height: 56, borderRadius: 20, borderCurve: "continuous", alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
