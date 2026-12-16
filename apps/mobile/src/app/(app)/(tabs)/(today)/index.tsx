import { leadInitials } from "@estateos/shared/leads";
import type { MobileDashboardRange } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useDashboard } from "@/api/dashboard";
import { DEFAULT_INVENTORY_FILTERS, useInventory } from "@/api/inventory";
import { useTasks } from "@/api/tasks";
import { useActionSheet } from "@/components/ui/action-sheet";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { useActiveCompany } from "@/features/company/active-company";
import { AskAiBanner, HeroCard, ListingsCarousel, OverviewCard, QuickAccess, SectionTitle, TodayHeader } from "@/features/today/today-cards";
import { RANGE_CHOICES } from "@/features/today/today-model";
import { UpNext } from "@/features/today/up-next";
import { appConfig } from "@/lib/app-config";
import { greeting } from "@/lib/greeting";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/**
 * 01 Today, in the rich look (2026-12-16): a greeting, the deep green hero with new leads, the
 * pipeline overview, quick access, what is due next, available listings and Ask AI.
 */
export default function TodayScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company, me } = useActiveCompany();
  const [range, setRange] = useState<MobileDashboardRange>("30d");
  const dashboard = useDashboard(company.id, range);
  const tasks = useTasks(company.id);
  const listings = useInventory(company.id, DEFAULT_INVENTORY_FILTERS);
  const { show, sheet } = useActionSheet();
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => new Date());

  const name = me.user.displayName?.trim() || me.user.email;
  const figuresFailed = dashboard.isError || dashboard.data?.leads.status === "error" || dashboard.data?.pipeline.status === "error";
  const figuresMessage = dashboard.isError
    ? reason(dashboard.error, "The figures did not load.")
    : dashboard.data?.leads.status === "error" ? dashboard.data.leads.message
      : dashboard.data?.pipeline.status === "error" ? dashboard.data.pipeline.message : "";
  const available = (listings.data?.pages[0]?.items ?? []).slice(0, 8);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([dashboard.refetch(), tasks.refetch(), listings.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
      >
        <View style={styles.padded}>
          <TodayHeader greeting={greeting(now)} name={name} initials={leadInitials(name) || null} onAccount={() => router.push("/account")} />
          <HeroCard dashboard={dashboard.data} />
          <OverviewCard
            dashboard={dashboard.data}
            onPickRange={() => show({ title: "Period", actions: RANGE_CHOICES.map(choice => ({ label: choice.label, onPress: () => setRange(choice.range) })) })}
          />
          {figuresFailed ? (
            <GroupedSection footer={figuresMessage}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void dashboard.refetch(); }} />
            </GroupedSection>
          ) : null}
          <QuickAccess />
          <UpNext
            tasks={tasks.data?.tasks}
            loading={tasks.isPending}
            error={tasks.isError && !tasks.data ? { message: reason(tasks.error, "Your tasks did not load."), retry: () => { void tasks.refetch(); } } : null}
            now={now}
          />
        </View>

        {available.length ? (
          <View style={styles.section}>
            <View style={styles.padded}>
              <SectionTitle title="Available listings" onSeeAll={() => router.navigate("/inventory")} seeAllLabel="See all listings in Inventory" />
            </View>
            <ListingsCarousel items={available} />
          </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: 18, paddingBottom: 40 },
  padded: { paddingHorizontal: space.screen, gap: 18 },
  section: { gap: 10 },
});
