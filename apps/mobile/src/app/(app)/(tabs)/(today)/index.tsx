import { leadInitials } from "@estateos/shared/leads";
import type { MobileDashboardRange } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";

import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { useDashboard } from "@/api/dashboard";
import { DEFAULT_INVENTORY_FILTERS, useInventory } from "@/api/inventory";
import { useQuietLeads } from "@/api/leads";
import { useTasks } from "@/api/tasks";
import { useTabBarScroll, useTabBarSpace } from "@/components/ui/floating-tab-bar";
import { GlassTarget } from "@/components/ui/glass-target";
import { GroupedSection } from "@/components/ui/grouped-section";
import { useLightStatusBar } from "@/lib/status-bar";
import { ListRow } from "@/components/ui/list-row";
import { OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { StatusStrip, useStripScroll } from "@/components/ui/status-strip";
import { useActiveCompany } from "@/features/company/active-company";
import { BAND_OVERLAP, TodayBand } from "@/features/today/today-band";
import { AskAiBanner, LeadsHero, ListingsCarousel, MetricCards, PeriodPicker, QuickAccess, SectionTitle, StagesCard, TodayHeader, TodaySearch } from "@/features/today/today-cards";
import { upNextRows } from "@/features/today/today-model";
import { UpNext } from "@/features/today/up-next";
import { appConfig } from "@/lib/app-config";
import { greeting } from "@/lib/greeting";
import { EASE_OUT } from "@/lib/motion";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** The sections rise in one after another the first time Today opens (it stays mounted, so tab switches do not replay it). */
const ENTER = Array.from({ length: 4 }, (_, index) => FadeInDown.duration(420).easing(EASE_OUT).delay(80 + index * 70));

/**
 * 01 Today (2027-01-02): the greeting, the period and the new leads straight on a deep emerald band;
 * over its end the page's rounded sheet with the four figures, quick access, what is due next, leads
 * by stage, available listings and Ask AI. Figures count up and the bars draw in when they arrive.
 */
export default function TodayScreen() {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const enter = (index: number) => (reduceMotion ? undefined : ENTER[index]);
  useLightStatusBar();
  const tabSpace = useTabBarSpace();
  const { scrolled, onScroll } = useStripScroll(useTabBarScroll());
  const { company, me } = useActiveCompany();
  const [range, setRange] = useState<MobileDashboardRange>("30d");
  const dashboard = useDashboard(company.id, range);
  const tasks = useTasks(company.id);
  const listings = useInventory(company.id, DEFAULT_INVENTORY_FILTERS);
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => new Date());

  // Only asked for when there is nothing due to show instead.
  const nothingDue = tasks.data !== undefined && upNextRows(tasks.data.tasks, now).length === 0;
  const quiet = useQuietLeads(company.id, nothingDue);

  const name = me.user.displayName?.trim() || me.user.email;
  const figuresFailed = waitsForInternet(dashboard) || dashboard.isError || dashboard.data?.leads.status === "error" || dashboard.data?.pipeline.status === "error";
  const figuresMessage = waitsForInternet(dashboard) ? OFFLINE_MESSAGE : dashboard.isError
    ? reason(dashboard.error, "The figures did not load.")
    : dashboard.data?.leads.status === "error" ? dashboard.data.leads.message
      : dashboard.data?.pipeline.status === "error" ? dashboard.data.pipeline.message : "";
  const available = (listings.data?.pages[0]?.items ?? []).slice(0, 8);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([dashboard.refetch(), tasks.refetch(), listings.refetch(), nothingDue ? quiet.refetch() : null]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <GlassTarget tab="(today)" style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      {colors.ground ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, groundStyle(colors)]} /> : null}
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing && dashboard.fetchStatus !== "paused"} onRefresh={refresh} tintColor="#FFFFFF" progressBackgroundColor={colors.surface} />}
      >
        <TodayBand>
          <TodayHeader greeting={greeting(now)} name={name} initials={leadInitials(name) || null} onAccount={() => router.push("/account")} />
          <TodaySearch />
          <PeriodPicker range={range} onChange={setRange} />
          <LeadsHero dashboard={dashboard.data} live={dashboard.fetchStatus !== "paused"} />
        </TodayBand>
        <View style={[styles.sheet, groundStyle(colors), { paddingBottom: 32 + tabSpace }]}>
          <View style={styles.padded}>
            <Animated.View entering={enter(0)}>
              <MetricCards dashboard={dashboard.data} />
            </Animated.View>
            {figuresFailed ? (
              <GroupedSection footer={figuresMessage}>
                <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void dashboard.refetch(); }} />
              </GroupedSection>
            ) : null}
            <OfflineNote query={dashboard} />
            <Animated.View entering={enter(1)}>
              <QuickAccess />
            </Animated.View>
            <Animated.View entering={enter(2)}>
              <UpNext
                tasks={tasks.data?.tasks}
                loading={tasks.isPending && !waitsForInternet(tasks)}
                error={(tasks.isError || waitsForInternet(tasks)) && !tasks.data ? { message: tasks.isError ? reason(tasks.error, "Your tasks did not load.") : OFFLINE_MESSAGE, retry: () => { void tasks.refetch(); } } : null}
                now={now}
                quiet={quiet.data?.leads ?? []}
              />
            </Animated.View>
            <StagesCard dashboard={dashboard.data} />
          </View>

          {available.length ? (
            <Animated.View entering={enter(3)} style={styles.section}>
              <View style={styles.padded}>
                <SectionTitle title="Available listings" onSeeAll={() => router.navigate("/inventory")} seeAllLabel="See all listings in Inventory" />
              </View>
              <ListingsCarousel items={available} />
            </Animated.View>
          ) : null}

          <View style={styles.padded}>
            <AskAiBanner />
            {appConfig().variant === "development" ? (
              <GroupedSection footer="Development builds only.">
                <ListRow title="Component gallery" onPress={() => router.push("/gallery")} />
              </GroupedSection>
            ) : null}
          </View>
        </View>
      </ScrollView>
      <StatusStrip scrolled={scrolled} />
    </GlassTarget>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  sheet: { flexGrow: 1, marginTop: -BAND_OVERLAP, paddingTop: 20, gap: 22, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  padded: { paddingHorizontal: space.screen, gap: 22 },
  section: { gap: 10 },
});
