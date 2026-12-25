import { leadInitials } from "@estateos/shared/leads";
import type { MobileDashboardRange } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { useDashboard } from "@/api/dashboard";
import { DEFAULT_INVENTORY_FILTERS, useInventory } from "@/api/inventory";
import { useQuietLeads } from "@/api/leads";
import { useTasks } from "@/api/tasks";
import { useActionSheet } from "@/components/ui/action-sheet";
import { useTabBarScroll, useTabBarSpace } from "@/components/ui/floating-tab-bar";
import { GlassTarget } from "@/components/ui/glass-target";
import { GroupedSection } from "@/components/ui/grouped-section";
import { useLightStatusBar } from "@/lib/status-bar";
import { ListRow } from "@/components/ui/list-row";
import { OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { useActiveCompany } from "@/features/company/active-company";
import { AuroraBand } from "@/features/today/aurora-band";
import { AskAiBanner, HeroCard, ListingsCarousel, OverviewCard, QuickAccess, SectionTitle, TodayHeader, TodaySearch } from "@/features/today/today-cards";
import { RANGE_CHOICES, upNextRows } from "@/features/today/today-model";
import { UpNext } from "@/features/today/up-next";
import { appConfig } from "@/lib/app-config";
import { greeting } from "@/lib/greeting";
import { EASE_OUT } from "@/lib/motion";
import { groundStyle, useColors } from "@/theme";
import { space } from "@/theme/tokens";

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** How far down the dark band reaches at the normal text size, and how far below the panel it ends. */
const BAND = 394;
const BAND_BELOW = 46;

/** The sections rise in one after another the first time Today opens (it stays mounted, so tab switches do not replay it). */
const ENTER = Array.from({ length: 6 }, (_, index) => FadeInDown.duration(420).easing(EASE_OUT).delay(80 + index * 70));

/**
 * 01 Today (2026-12-16): the greeting and the new-leads glass panel on an aurora band, then the
 * pipeline overview, quick access, what is due next, available listings and Ask AI. Figures count
 * up and the daily bars draw in when they arrive.
 */
export default function TodayScreen() {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const enter = (index: number) => (reduceMotion ? undefined : ENTER[index]);
  useLightStatusBar();
  const tabSpace = useTabBarSpace();
  const onTabBarScroll = useTabBarScroll();
  const insets = useSafeAreaInsets();
  // The white text of the new-leads panel needs the dark band behind it, however tall large text makes it.
  const [band, setBand] = useState(BAND);
  const { company, me } = useActiveCompany();
  const [range, setRange] = useState<MobileDashboardRange>("30d");
  const dashboard = useDashboard(company.id, range);
  const tasks = useTasks(company.id);
  const listings = useInventory(company.id, DEFAULT_INVENTORY_FILTERS);
  const { show, sheet } = useActionSheet();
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
        onScroll={onTabBarScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: 40 + tabSpace }]}
        refreshControl={<RefreshControl refreshing={refreshing && dashboard.fetchStatus !== "paused"} onRefresh={refresh} tintColor="#FFFFFF" progressBackgroundColor={colors.surface} />}
      >
        <AuroraBand height={insets.top + 8 + band} />
        <View style={styles.padded}>
          <Animated.View entering={enter(0)}>
            <TodayHeader greeting={greeting(now)} name={name} initials={leadInitials(name) || null} onAccount={() => router.push("/account")} />
          </Animated.View>
          <Animated.View entering={enter(0)}>
            <TodaySearch />
          </Animated.View>
          <Animated.View entering={enter(1)} onLayout={({ nativeEvent: { layout } }) => setBand(Math.max(BAND, Math.round(layout.y + layout.height) + BAND_BELOW))}>
            <HeroCard dashboard={dashboard.data} live={dashboard.fetchStatus !== "paused"} />
          </Animated.View>
          <Animated.View entering={enter(2)}>
            <OverviewCard
              dashboard={dashboard.data}
              onPickRange={() => show({ title: "Period", actions: RANGE_CHOICES.map(choice => ({ label: choice.label, selected: choice.range === range, onPress: () => setRange(choice.range) })) })}
            />
          </Animated.View>
          {figuresFailed ? (
            <GroupedSection footer={figuresMessage}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void dashboard.refetch(); }} />
            </GroupedSection>
          ) : null}
          <OfflineNote query={dashboard} />
          <Animated.View entering={enter(3)}>
            <QuickAccess />
          </Animated.View>
          <Animated.View entering={enter(4)}>
            <UpNext
              tasks={tasks.data?.tasks}
              loading={tasks.isPending && !waitsForInternet(tasks)}
              error={(tasks.isError || waitsForInternet(tasks)) && !tasks.data ? { message: tasks.isError ? reason(tasks.error, "Your tasks did not load.") : OFFLINE_MESSAGE, retry: () => { void tasks.refetch(); } } : null}
              now={now}
              quiet={quiet.data?.leads ?? []}
            />
          </Animated.View>
        </View>

        {available.length ? (
          <Animated.View entering={enter(5)} style={styles.section}>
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
      </ScrollView>
      {sheet}
    </GlassTarget>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: 18, paddingBottom: 40 },
  padded: { paddingHorizontal: space.screen, gap: 18 },
  section: { gap: 10 },
});
