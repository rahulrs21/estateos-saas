import type { MobileTask } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useCompleteTask, useTasks } from "@/api/tasks";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { agendaRow, agendaSections, completedSubtitle, dayTitle, monthHeading, sameWeekdayIn, todayNumber } from "@/features/agenda/agenda-model";
import { AgendaHeading, EmptyDay, HeroWeekStrip, TaskCard } from "@/features/agenda/agenda-rich";
import { useActiveCompany } from "@/features/company/active-company";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** 04 Agenda in the rich look: the week on the green header, then overdue tasks, the chosen day and what was done here. */
export default function AgendaScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const tasks = useTasks(company.id);
  const complete = useCompleteTask(company.id);
  // One clock for the visit, so the strip and the sections agree.
  const [now] = useState(() => new Date());
  const [selected, setSelected] = useState(() => todayNumber(now));
  const [completed, setCompleted] = useState<{ task: MobileTask; doneAt: Date }[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const sections = useMemo(() => agendaSections(tasks.data?.tasks ?? [], selected, now), [tasks.data, selected, now]);
  const heading = monthHeading(selected);
  const isToday = selected === todayNumber(now);

  const done = (task: MobileTask) => {
    setCompleted(current => [{ task, doneAt: new Date() }, ...current]);
    complete.mutate(task, {
      // The server refused: the hook puts the task back and says why; it leaves Completed.
      onError: () => setCompleted(current => current.filter(entry => !(entry.task.id === task.id && entry.task.kind === task.kind))),
    });
  };

  const refresh = async () => {
    setRefreshing(true);
    try { await tasks.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={refreshing && tasks.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
      >
        <HeroHeader title={heading.title} subtitle={heading.subtitle} onBack={() => router.back()}>
          <HeroWeekStrip now={now} selected={selected} onSelect={setSelected} onWeekChange={week => setSelected(current => sameWeekdayIn(week, current, now))} />
        </HeroHeader>

        <View style={[styles.sheet, groundStyle(colors)]}>
          <OfflineNote query={tasks} />
          {waitsForInternet(tasks) ? (
            <NoInternet onRetry={() => { void tasks.refetch(); }} />
          ) : tasks.isPending ? (
            <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading tasks" />
          ) : tasks.isError && !tasks.data ? (
            <GroupedSection footer={tasks.error instanceof ApiError ? tasks.error.message : "Your tasks did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void tasks.refetch(); }} />
            </GroupedSection>
          ) : (
            <>
              {sections.overdue.length ? (
                <View style={styles.section}>
                  <AgendaHeading title="Overdue" count={sections.overdue.length} color="destructive" />
                  {sections.overdue.map(row => <TaskCard key={row.key} row={row} onComplete={() => done(row.task)} />)}
                </View>
              ) : null}

              <View style={styles.section}>
                <AgendaHeading title={dayTitle(selected, now)} count={sections.day.length} />
                {sections.day.length
                  ? sections.day.map(row => <TaskCard key={row.key} row={row} onComplete={() => done(row.task)} />)
                  : <EmptyDay message={isToday ? "Nothing else is due today." : `Nothing is due on ${dayTitle(selected, now)}.`} />}
              </View>

              {completed.length ? (
                <View style={styles.section}>
                  <AgendaHeading title="Completed" count={completed.length} />
                  {completed.map(entry => (
                    <TaskCard key={`${entry.task.kind}:${entry.task.id}`} row={agendaRow(entry.task, now)} done doneSubtitle={completedSubtitle(entry.task, entry.doneAt)} />
                  ))}
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingHorizontal: space.screen, paddingTop: 20, gap: 22 },
  section: { gap: 10 },
  loading: { marginTop: 32 },
});
