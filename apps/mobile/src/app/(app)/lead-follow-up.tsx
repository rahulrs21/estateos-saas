import { createFollowUpSchema, formatLeadDate } from "@estateos/shared/leads";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useLead, useScheduleFollowUp } from "@/api/leads";
import { Glyph } from "@/components/ui/glyph";
import { FilterPill } from "@/components/ui/pill";
import { FieldBox, FormCard, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { dubaiDateTime, FOLLOW_UP_TIMES, followUpDays, followUpPresets } from "@/lib/follow-up-presets";
import { addToCalendar } from "@/lib/phone-cards";
import { useDiscardGuard } from "@/lib/use-discard-guard";
import { useColors } from "@/theme";

type When = { kind: "preset"; at: string } | { kind: "custom"; day: number; minutes: number | null };

/** Schedules a follow-up on a lead, in Dubai time, without replacing the others (as on the web). */
export default function LeadFollowUpScreen() {
  // `title` prefills the follow-up (Lead detail's "viewing" tile).
  const { leadId = "", title: suggested = "" } = useLocalSearchParams<{ leadId: string; title?: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const toast = useToast();
  const finish = useFinish();
  const lead = useLead(company.id, leadId).data?.lead;
  const schedule = useScheduleFollowUp(company.id, leadId);
  // One clock for the whole visit, so the choices do not shift while someone picks.
  const [now] = useState(() => new Date());
  const presets = useMemo(() => followUpPresets(now), [now]);
  const days = useMemo(() => followUpDays(now), [now]);
  const [title, setTitle] = useState(suggested.slice(0, 200));
  const [when, setWhen] = useState<When | null>(presets[0] ? { kind: "preset", at: presets[0].at } : null);
  const [calendar, setCalendar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dueAt = when?.kind === "preset" ? when.at : when && when.minutes !== null ? dubaiDateTime(when.day, when.minutes, now) : null;
  // A prefilled title the member has not changed is not unsaved work.
  const dirty = title.trim().length > 0 && title.trim() !== suggested.trim();
  const guard = useDiscardGuard(dirty, { title: "Discard this follow-up?", message: "It will not be scheduled." });

  function save() {
    if (schedule.isPending) return;
    const parsed = createFollowUpSchema.safeParse({ leadId, title, dueAt: dueAt ?? "" });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue?.path[0] === "title" ? "Enter what the follow-up is about." : "Choose a future time within one year.");
      return;
    }
    setError(null);
    const { title: what, dueAt: at } = parsed.data;
    schedule.mutate({ title: what, dueAt: at }, {
      onSuccess: () => {
        guard.leave();
        finish("Follow-up scheduled", () => {
          router.back();
          if (!calendar) return;
          addToCalendar({ id: `${leadId}-${Date.parse(at)}`, title: lead ? `${what} (${lead.name})` : what, startsAt: at, minutes: 30, reminder: 15 })
            .catch(() => toast("Scheduled, but this phone could not open its calendar", "error"));
        }, { quiet: true });
      },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The follow-up could not be scheduled. Try again."),
    });
  }

  const pastTimeToday = (minutes: number) => when?.kind === "custom" && when.day === 0 && pastTimeTodayFor(minutes, now);

  return (
    <RichSheet
      title="Schedule Follow-up"
      subtitle={lead ? `For ${lead.name}` : "In Dubai time"}
      onClose={() => router.back()}
      message={error}
      action={{ title: "Schedule Follow-up", busyLabel: "Scheduling", disabled: !title.trim() || !dueAt, busy: schedule.isPending, onPress: save }}
    >
      {/* Unsaved work cannot be swiped away: the discard question asks first. */}
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />

      <FormCard symbol="checkCircle" title="What to do">
        <FieldBox
          label="What to do"
          value={title}
          onChangeText={value => { setTitle(value); setError(null); }}
          placeholder="Call to discuss requirements"
          maxLength={500}
          autoFocus
          returnKeyType="done"
          editable={!schedule.isPending}
          invalid={Boolean(error) && !title.trim()}
        />
      </FormCard>

      <FormCard symbol="calendar" title="When" footer="Dubai time.">
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {presets.map(preset => (
            <FilterPill
              key={preset.key}
              choice
              label={preset.label}
              selected={when?.kind === "preset" && when.at === preset.at}
              onPress={() => { setWhen({ kind: "preset", at: preset.at }); setError(null); }}
            />
          ))}
          <FilterPill
            choice
            label="Pick a time"
            selected={when?.kind === "custom"}
            onPress={() => { setWhen({ kind: "custom", day: 1, minutes: 10 * 60 }); setError(null); }}
          />
        </View>

        {when?.kind === "custom" ? (
          <>
            <Text variant="footnote" weight="600" color="secondaryLabel">Day</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} accessibilityRole="radiogroup">
              {days.map(day => (
                <FilterPill
                  key={day.offset}
                  choice
                  label={day.label}
                  selected={when.day === day.offset}
                  onPress={() => setWhen({ kind: "custom", day: day.offset, minutes: day.offset === 0 && when.minutes !== null && pastTimeTodayFor(when.minutes, now) ? null : when.minutes })}
                />
              ))}
            </ScrollView>
            <Text variant="footnote" weight="600" color="secondaryLabel">Time</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} accessibilityRole="radiogroup">
              {FOLLOW_UP_TIMES.map(time => (
                <FilterPill
                  key={time.minutes}
                  choice
                  label={time.label}
                  selected={when.minutes === time.minutes}
                  disabled={Boolean(pastTimeToday(time.minutes))}
                  onPress={() => setWhen({ ...when, minutes: time.minutes })}
                />
              ))}
            </ScrollView>
          </>
        ) : null}

        <View style={[styles.summary, { backgroundColor: colors.circleFill }]} accessibilityLiveRegion="polite">
          <Glyph name="calendar" size={16} color={colors.tint} />
          <Text variant="subhead" weight="600" style={styles.summaryText}>{dueAt ? `${formatLeadDate(dueAt, true)} (Dubai time)` : "Choose a time"}</Text>
        </View>
        <SwitchRow title="Add to my phone's calendar" symbol="calendarFill" value={calendar} onValueChange={setCalendar} disabled={schedule.isPending} />
      </FormCard>
    </RichSheet>
  );
}

/** Whether a time of day has already passed today in Dubai. */
function pastTimeTodayFor(minutes: number, now: Date) {
  return Date.parse(dubaiDateTime(0, minutes, now)) <= now.getTime();
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  strip: { gap: 8, paddingEnd: 8 },
  summary: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, borderCurve: "continuous" },
  summaryText: { flex: 1 },
});
