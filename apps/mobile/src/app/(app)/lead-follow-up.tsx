import { createFollowUpSchema, formatLeadDate } from "@estateos/shared/leads";
import { radius, spacing } from "@estateos/shared/tokens";
import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useLead, useScheduleFollowUp } from "@/api/leads";
import { Button } from "@/design/button";
import { FilterChip } from "@/design/chip";
import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { dubaiDateTime, FOLLOW_UP_TIMES, followUpDays, followUpPresets } from "@/lib/follow-up-presets";

type When = { kind: "preset"; at: string } | { kind: "custom"; day: number; minutes: number | null };

/** Schedules a follow-up on a lead, in Dubai time, without replacing the others (as on the web). */
export default function LeadFollowUpScreen() {
  // `title` prefills the follow-up (Lead detail's "viewing" tile).
  const { leadId = "", title: suggested = "" } = useLocalSearchParams<{ leadId: string; title?: string }>();
  const { company } = useActiveCompany();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const lead = useLead(company.id, leadId).data?.lead;
  const schedule = useScheduleFollowUp(company.id, leadId);
  // One clock for the whole visit, so the choices do not shift while someone picks.
  const [now] = useState(() => new Date());
  const presets = useMemo(() => followUpPresets(now), [now]);
  const days = useMemo(() => followUpDays(now), [now]);
  const [title, setTitle] = useState(suggested.slice(0, 200));
  const [when, setWhen] = useState<When | null>(presets[0] ? { kind: "preset", at: presets[0].at } : null);
  const [error, setError] = useState<string | null>(null);

  const dueAt = when?.kind === "preset" ? when.at : when && when.minutes !== null ? dubaiDateTime(when.day, when.minutes, now) : null;
  // A prefilled title the member has not changed is not unsaved work.
  const dirty = title.trim().length > 0 && title.trim() !== suggested.trim();
  const allowLeave = usePreventRemove(dirty && !schedule.isSuccess, ({ repeat }) => {
    Alert.alert("Discard this follow-up?", "It will not be scheduled.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: repeat },
    ]);
  });

  function save() {
    if (schedule.isPending) return;
    const parsed = createFollowUpSchema.safeParse({ leadId, title, dueAt: dueAt ?? "" });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue?.path[0] === "title" ? "Enter what the follow-up is about." : "Choose a future time within one year.");
      return;
    }
    setError(null);
    schedule.mutate({ title: parsed.data.title, dueAt: parsed.data.dueAt }, {
      onSuccess: () => {
        allowLeave();
        router.back();
      },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The follow-up could not be scheduled. Try again."),
    });
  }

  const pastTimeToday = (minutes: number) => when?.kind === "custom" && when.day === 0 && pastTimeTodayFor(minutes, now);

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {/* Unsaved work cannot be swiped away: the discard question asks first. */}
      <Stack.Screen options={{ gestureEnabled: !(dirty && !schedule.isSuccess) }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {lead ? <Text tone="muted">For {lead.name}</Text> : null}
        <TextField
          label="What to do"
          value={title}
          onChangeText={value => { setTitle(value); setError(null); }}
          placeholder="Call to discuss requirements"
          maxLength={500}
          autoFocus
          returnKeyType="done"
          editable={!schedule.isPending}
        />

        <View style={styles.group}>
          <Text variant="footnote" weight="600" tone="muted">When</Text>
          <View style={styles.wrap}>
            {presets.map(preset => (
              <FilterChip
                key={preset.key}
                label={preset.label}
                selected={when?.kind === "preset" && when.at === preset.at}
                onPress={() => { setWhen({ kind: "preset", at: preset.at }); setError(null); }}
              />
            ))}
            <FilterChip
              label="Pick a time"
              icon="calendar"
              selected={when?.kind === "custom"}
              onPress={() => { setWhen({ kind: "custom", day: 1, minutes: 10 * 60 }); setError(null); }}
            />
          </View>
        </View>

        {when?.kind === "custom" ? (
          <>
            <View style={styles.group}>
              <Text variant="footnote" weight="600" tone="muted">Day</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                {days.map(day => (
                  <FilterChip
                    key={day.offset}
                    label={day.label}
                    selected={when.day === day.offset}
                    onPress={() => setWhen({ kind: "custom", day: day.offset, minutes: day.offset === 0 && when.minutes !== null && pastTimeTodayFor(when.minutes, now) ? null : when.minutes })}
                  />
                ))}
              </ScrollView>
            </View>
            <View style={styles.group}>
              <Text variant="footnote" weight="600" tone="muted">Time (Dubai)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                {FOLLOW_UP_TIMES.map(time => (
                  <FilterChip
                    key={time.minutes}
                    label={time.label}
                    selected={when.minutes === time.minutes}
                    disabled={pastTimeToday(time.minutes)}
                    onPress={() => setWhen({ ...when, minutes: time.minutes })}
                  />
                ))}
              </ScrollView>
            </View>
          </>
        ) : null}

        <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityLiveRegion="polite">
          <Icon name="calendar" size={18} color={colors.primary} />
          <Text weight="600" style={styles.summaryText}>{dueAt ? `${formatLeadDate(dueAt, true)} (Dubai time)` : "Choose a time"}</Text>
        </View>

        {error ? <Text variant="footnote" tone="destructive" accessibilityRole="alert">{error}</Text> : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[3], borderTopColor: colors.border }]}>
        <Button title="Schedule follow-up" loading={schedule.isPending} disabled={!title.trim() || !dueAt} onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Whether a time of day has already passed today in Dubai. */
function pastTimeTodayFor(minutes: number, now: Date) {
  return Date.parse(dubaiDateTime(0, minutes, now)) <= now.getTime();
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing[4], gap: spacing[5] },
  group: { gap: spacing[2] },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  strip: { gap: spacing[2], paddingEnd: spacing[4] },
  summary: { flexDirection: "row", alignItems: "center", gap: spacing[3], padding: spacing[4], borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  summaryText: { flex: 1 },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[3], borderTopWidth: StyleSheet.hairlineWidth },
});
