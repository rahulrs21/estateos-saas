import type { MobileTask } from "@estateos/shared/mobile";
import { useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useCompleteTask, useTasks } from "@/api/tasks";
import { GroupedSection } from "@/components/ui/grouped-section";
import { LargeTitleScreen } from "@/components/ui/large-title-screen";
import { ListRow } from "@/components/ui/list-row";
import { agendaRow, agendaSections, completedSubtitle, dayTitle, monthHeading, sameWeekdayIn, todayNumber } from "@/features/agenda/agenda-model";
import { AgendaSection, NoEvents, TaskRow, WeekStrip } from "@/features/agenda/agenda-parts";
import { useActiveCompany } from "@/features/company/active-company";
import { useColors } from "@/theme";

/** Where a task's row starts its text: after the 26 pt circle and the 12 pt gap. */
const ROW_INSET = 16 + 26 + 12;

/** 04 Agenda (DESIGN_SPEC.md, section 4): overdue tasks, the chosen day, and what was done here. */
export default function AgendaScreen() {
  const colors = useColors();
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
    <LargeTitleScreen
      header="plain"
      title={heading.title}
      subtitle={heading.subtitle}
      subtitleVariant="subhead"
      gap={14}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
    >
      <WeekStrip
        now={now}
        selected={selected}
        onSelect={setSelected}
        onWeekChange={week => setSelected(current => sameWeekdayIn(week, current, now))}
      />

      {tasks.isPending ? (
        <View style={styles.loading} accessible accessibilityLabel="Loading tasks"><ActivityIndicator color={colors.secondaryLabel} /></View>
      ) : tasks.isError && !tasks.data ? (
        <GroupedSection footer={tasks.error instanceof ApiError ? tasks.error.message : "Your tasks did not load."}>
          <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void tasks.refetch(); }} />
        </GroupedSection>
      ) : (
        <>
          {sections.overdue.length ? (
            <AgendaSection title="Overdue" color="destructive">
              <GroupedSection separatorInset={ROW_INSET}>
                {sections.overdue.map(row => <TaskRow key={row.key} row={row} onComplete={() => done(row.task)} />)}
              </GroupedSection>
            </AgendaSection>
          ) : null}

          <AgendaSection title={dayTitle(selected, now)}>
            {sections.day.length ? (
              <GroupedSection separatorInset={ROW_INSET}>
                {sections.day.map(row => <TaskRow key={row.key} row={row} onComplete={() => done(row.task)} />)}
              </GroupedSection>
            ) : (
              <NoEvents message={isToday ? "Nothing else is due today." : `Nothing is due on ${dayTitle(selected, now)}.`} />
            )}
          </AgendaSection>

          {completed.length ? (
            <AgendaSection title="Completed">
              <GroupedSection separatorInset={ROW_INSET}>
                {completed.map(entry => (
                  <TaskRow key={`${entry.task.kind}:${entry.task.id}`} row={agendaRow(entry.task, now)} done doneSubtitle={completedSubtitle(entry.task, entry.doneAt)} />
                ))}
              </GroupedSection>
            </AgendaSection>
          ) : null}
        </>
      )}
    </LargeTitleScreen>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: 48, alignItems: "center" },
});
