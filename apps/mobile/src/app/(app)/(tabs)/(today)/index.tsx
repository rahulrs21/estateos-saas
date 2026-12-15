import { leadInitials } from "@estateos/shared/leads";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, StyleSheet } from "react-native";

import { ApiError } from "@/api/client";
import { useDashboard } from "@/api/dashboard";
import { useTasks } from "@/api/tasks";
import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { LargeTitleScreen } from "@/components/ui/large-title-screen";
import { ListRow } from "@/components/ui/list-row";
import { useActiveCompany } from "@/features/company/active-company";
import { todayEyebrow } from "@/features/today/today-model";
import { TodayWidgets } from "@/features/today/today-widgets";
import { UpNext } from "@/features/today/up-next";
import { appConfig } from "@/lib/app-config";
import { useColors } from "@/theme";
import { PRESSED_OPACITY } from "@/theme/tokens";

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** 01 Today (DESIGN_SPEC.md, section 4): the last 30 days at a glance, and what is due next. */
export default function TodayScreen() {
  const colors = useColors();
  const { company, me } = useActiveCompany();
  const dashboard = useDashboard(company.id, "30d");
  const tasks = useTasks(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const now = new Date();

  const name = me.user.displayName?.trim() || me.user.email;
  const figuresFailed = dashboard.isError || dashboard.data?.leads.status === "error" || dashboard.data?.pipeline.status === "error";
  const figuresMessage = dashboard.isError
    ? reason(dashboard.error, "The figures did not load.")
    : dashboard.data?.leads.status === "error" ? dashboard.data.leads.message
      : dashboard.data?.pipeline.status === "error" ? dashboard.data.pipeline.message : "";

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([dashboard.refetch(), tasks.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <LargeTitleScreen
      header="none"
      eyebrow={todayEyebrow(now)}
      title="Today"
      gap={12}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
      accessory={(
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New lead"
            onPress={() => router.push("/new-lead")}
            hitSlop={4}
            style={({ pressed }) => [styles.round, { backgroundColor: colors.surface }, pressed ? styles.pressed : null]}
          >
            <Glyph name="plus" size={18} color={colors.tint} weight="semibold" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Account, ${name}`}
            onPress={() => router.push("/account")}
            hitSlop={4}
            style={({ pressed }) => (pressed ? styles.pressed : null)}
          >
            <Monogram initials={leadInitials(name) || null} size={36} tone="brand" />
          </Pressable>
        </>
      )}
    >
      <TodayWidgets dashboard={dashboard.data} />
      {figuresFailed ? (
        <GroupedSection footer={figuresMessage}>
          <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void dashboard.refetch(); }} />
        </GroupedSection>
      ) : null}
      <UpNext
        tasks={tasks.data?.tasks}
        loading={tasks.isPending}
        error={tasks.isError && !tasks.data ? { message: reason(tasks.error, "Your tasks did not load."), retry: () => { void tasks.refetch(); } } : null}
        now={now}
      />
      {appConfig().variant === "development" ? (
        <GroupedSection footer="Development builds only.">
          <ListRow title="Component gallery" onPress={() => router.push("/gallery")} />
        </GroupedSection>
      ) : null}
    </LargeTitleScreen>
  );
}

const styles = StyleSheet.create({
  round: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: PRESSED_OPACITY },
});
