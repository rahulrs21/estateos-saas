import type { MobileTask } from "@estateos/shared/mobile";
import { classifyDue, type AgendaDue } from "@estateos/shared/tasks";
import { spacing } from "@estateos/shared/tokens";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, SectionList, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useCompleteTask, useTasks } from "@/api/tasks";
import { FilterChip } from "@/design/chip";
import { Icon, type IconName } from "@/design/icon";
import { BrandHeader } from "@/design/brand-header";
import { CountUp } from "@/design/motion";
import { EmptyState, ErrorState, OfflineBanner } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme, type Theme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { LeadRowSkeleton } from "@/features/leads/lead-row";
import { TaskRow } from "@/features/tasks/task-row";

type Filter = "ALL" | "FOLLOW_UP" | "WORK_TASK" | "QUEUE";

/** The web task list's groups, in order. */
const GROUPS: { due: AgendaDue; title: string; icon: IconName; tone: keyof Theme["tiles"] }[] = [
  { due: "OVERDUE", title: "Overdue", icon: "warning", tone: "rose" },
  { due: "TODAY", title: "Due today", icon: "clock", tone: "amber" },
  { due: "THIS_WEEK", title: "Next 7 days", icon: "calendar", tone: "blue" },
  { due: "LATER", title: "Later", icon: "calendar", tone: "teal" },
];

export default function TasksScreen() {
  const { colors, materials, tiles } = useTheme();
  const { company } = useActiveCompany();
  const tasks = useTasks(company.id);
  const complete = useCompleteTask(company.id);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [refreshing, setRefreshing] = useState(false);
  // Groups use the moment the list arrived, so "overdue" and "today" agree across rows.
  const now = useMemo(() => new Date(tasks.dataUpdatedAt), [tasks.dataUpdatedAt]);

  const all = useMemo(() => tasks.data?.tasks ?? [], [tasks.data]);
  const hasQueue = all.some(task => task.queue);
  const visible = all.filter(task => filter === "ALL" || (filter === "QUEUE" ? task.queue : task.kind === filter));
  const sections = GROUPS.map(group => ({ ...group, data: visible.filter(task => classifyDue(task.dueAt, now) === group.due) })).filter(section => section.data.length);
  const overdue = all.filter(task => classifyDue(task.dueAt, now) === "OVERDUE").length;

  const open = useCallback((task: MobileTask) => {
    if (task.leadId) router.navigate({ pathname: "/leads/[leadId]", params: { leadId: task.leadId } });
  }, []);
  const done = useCallback((task: MobileTask) => complete.mutate(task), [complete]);

  async function refresh() {
    setRefreshing(true);
    await tasks.refetch();
    setRefreshing(false);
  }

  const eyebrow = tasks.data ? (all.length ? `${all.length} open${overdue ? ` · ${overdue} overdue` : ""}` : "All caught up") : " ";

  return (
    <View style={[styles.screen, { backgroundColor: materials.canvas }]}>
      <BrandHeader title="Tasks" eyebrow={eyebrow}>
        {tasks.data && all.length ? <DueSummary all={all} now={now} /> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <FilterChip tone="onBrand" label="All" selected={filter === "ALL"} onPress={() => setFilter("ALL")} />
          <FilterChip tone="onBrand" label="Follow-ups" icon="leads" selected={filter === "FOLLOW_UP"} onPress={() => setFilter("FOLLOW_UP")} />
          <FilterChip tone="onBrand" label="Work tasks" icon="tasks" selected={filter === "WORK_TASK"} onPress={() => setFilter("WORK_TASK")} />
          {hasQueue ? <FilterChip tone="onBrand" label="Team queue" icon="person" selected={filter === "QUEUE"} onPress={() => setFilter("QUEUE")} /> : null}
        </ScrollView>
      </BrandHeader>
      <View style={styles.banner}><OfflineBanner /></View>

      {tasks.isPending ? (
        <View>{Array.from({ length: 6 }, (_, index) => <LeadRowSkeleton key={index} />)}</View>
      ) : tasks.isError && !tasks.data ? (
        <ErrorState message={tasks.error instanceof ApiError ? tasks.error.message : "Your tasks did not load."} onRetry={() => tasks.refetch()} retrying={tasks.isRefetching} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={task => `${task.kind}:${task.id}`}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader} accessibilityRole="header">
              <View style={[styles.sectionIcon, { backgroundColor: tiles[section.tone].bg }]}><Icon name={section.icon} size={14} color={tiles[section.tone].fg} /></View>
              <Text weight="800">{section.title}</Text>
              <Text variant="footnote" tone="muted">{section.data.length}</Text>
            </View>
          )}
          renderItem={({ item, section, index }) => (
            <TaskRow task={item} due={section.due} now={now} onComplete={done} onOpen={item.leadId ? open : undefined} order={GROUPS.findIndex(group => group.due === section.due) * 3 + index} />
          )}
          ListEmptyComponent={
            all.length
              ? <EmptyState icon="tasks" title="Nothing here" message="No open tasks match this filter." />
              : <EmptyState icon="checkCircle" title="All caught up" message="Follow-ups and tasks assigned to you appear here, soonest first." />
          }
          ListFooterComponent={tasks.data?.truncated ? <Text variant="footnote" tone="muted" align="center" style={styles.more}>Showing the first 100 of each kind. The rest are on the web.</Text> : undefined}
        />
      )}
    </View>
  );
}

/** The header's three counts: what is overdue, due today and due this week, counting up. */
function DueSummary({ all, now }: { all: MobileTask[]; now: Date }) {
  const counts: Record<AgendaDue, number> = { OVERDUE: 0, TODAY: 0, THIS_WEEK: 0, LATER: 0 };
  for (const task of all) counts[classifyDue(task.dueAt, now)] += 1;
  const items: { due: AgendaDue; label: string; dot: string }[] = [
    { due: "OVERDUE", label: "Overdue", dot: "#fb7185" },
    { due: "TODAY", label: "Today", dot: "#fbbf24" },
    { due: "THIS_WEEK", label: "This week", dot: "#7dd3fc" },
  ];
  return (
    <View style={styles.summary}>
      {items.map(item => (
        <View key={item.due} style={styles.summaryItem} accessible accessibilityLabel={`${item.label}, ${counts[item.due]}`}>
          <CountUp value={counts[item.due]} variant="title2" weight="800" style={styles.summaryNumber} maxFontSizeMultiplier={1.3} />
          <View style={styles.summaryLabel}>
            <View style={[styles.summaryDot, { backgroundColor: item.dot }]} />
            <Text variant="caption" weight="700" style={styles.summaryText} numberOfLines={1}>{item.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", gap: spacing[2], paddingHorizontal: spacing[4] },
  summaryItem: { flex: 1, gap: 2, paddingVertical: spacing[3], paddingHorizontal: spacing[3], borderRadius: 18, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.12)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.25)" },
  summaryNumber: { color: "#ffffff" },
  summaryLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  summaryDot: { width: 7, height: 7, borderRadius: 4 },
  summaryText: { color: "rgba(255,255,255,0.88)" },
  screen: { flex: 1 },
  chips: { gap: spacing[2], paddingHorizontal: spacing[4] },
  banner: { paddingHorizontal: spacing[4] },
  list: { paddingBottom: spacing[12] },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[5], paddingTop: spacing[4], paddingBottom: spacing[2] },
  sectionIcon: { width: 24, height: 24, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  more: { padding: spacing[4] },
});
