import type { MobileLeadDetail, MobileLeadInsights } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { Photo } from "@/components/ui/photo";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, size, type } from "@/theme/tokens";

import { leadRowInitials } from "./leads-model";
import { activityRows, createdFooter, languageName, type PipelineView } from "./lead-detail-model";

type Lead = MobileLeadDetail["lead"];

/** The centred header: 96 pt avatar, name, "Stage · Urgent". */
export function LeadHeader({ name, stage, urgent }: { name: string; stage: string; urgent: boolean }) {
  return (
    <View style={styles.header}>
      <Monogram initials={leadRowInitials(name)} size={size.leadAvatar} />
      <Text variant="title1" accessibilityRole="header" style={styles.name}>{name}</Text>
      <Text variant="subhead" color="secondaryLabel">
        {stage}
        {urgent ? <Text variant="subhead" color="overdueText">{" · Urgent"}</Text> : null}
      </Text>
    </View>
  );
}

/** Mobile and email in the tint (they call and write), then nationality and language side by side. */
export function ContactSection({ lead, onCall, onEmail }: { lead: Lead; onCall: (() => void) | null; onEmail: (() => void) | null }) {
  const nationality = lead.nationality;
  const language = languageName(lead.preferredLanguage);
  return (
    <GroupedSection>
      {lead.phone ? (
        <ListRow overline="mobile" title={lead.phone} titleColor={onCall ? "tint" : "label"} accessory="none" paddingVertical={10}
          onPress={onCall ?? undefined} accessibilityLabel={`mobile, ${lead.phone}`} accessibilityHint={onCall ? "Calls this number" : undefined} />
      ) : null}
      {lead.email ? (
        <ListRow overline="email" title={lead.email} titleColor={onEmail ? "tint" : "label"} accessory="none" paddingVertical={10}
          onPress={onEmail ?? undefined} accessibilityLabel={`email, ${lead.email}`} accessibilityHint={onEmail ? "Writes an email" : undefined} />
      ) : null}
      {nationality || language ? (
        <View style={styles.pairRow} accessible accessibilityLabel={[nationality ? `nationality, ${nationality}` : null, language ? `language, ${language}` : null].filter(Boolean).join(", ")}>
          {nationality ? <View><Text variant="footnote" color="secondaryLabel">nationality</Text><Text variant="body">{nationality}</Text></View> : null}
          {language ? <View><Text variant="footnote" color="secondaryLabel">language</Text><Text variant="body">{language}</Text></View> : null}
        </View>
      ) : null}
      {!lead.phone && !lead.email && !nationality && !language ? <ListRow title="No contact details" titleColor="secondaryLabel" /> : null}
    </GroupedSection>
  );
}

/** PIPELINE: the stage and its progress (tap for every stage), then "Move to …" one step on. */
export function PipelineSection({ stage, pipeline, onOpenStages, onAdvance, moving }: {
  stage: string; pipeline: PipelineView; onOpenStages: (() => void) | null; onAdvance: () => void; moving: boolean;
}) {
  const colors = useColors();
  const done = pipeline.steps.filter(step => step.done).length;
  return (
    <GroupedSection header="PIPELINE">
      <Pressable
        disabled={!onOpenStages}
        onPress={onOpenStages ?? undefined}
        accessibilityRole={onOpenStages ? "button" : undefined}
        accessibilityLabel={`Stage, ${stage}${pipeline.steps.length ? `, step ${done} of ${pipeline.steps.length}` : ""}`}
        accessibilityHint={onOpenStages ? "Shows every stage" : undefined}
        style={({ pressed }) => [styles.stageBlock, pressed ? { backgroundColor: colors.rowPressed } : null]}
      >
        <View style={styles.stageLine}>
          <Text variant="body">Stage</Text>
          <Text variant="body" color="secondaryLabel" numberOfLines={1} style={styles.shrink}>{stage}</Text>
        </View>
        {pipeline.steps.length ? (
          <View style={styles.progress}>
            {pipeline.steps.map(step => <View key={step.name} style={[styles.segment, { backgroundColor: step.done ? colors.tint : colors.chartEmpty }]} />)}
          </View>
        ) : null}
      </Pressable>
      {pipeline.next ? (
        <ListRow title={`Move to ${pipeline.next.name}`} titleColor="tint" accessory="none" onPress={onAdvance} disabled={moving} />
      ) : null}
    </GroupedSection>
  );
}

/** The AI card: the suggested next step from EstateOS rules, the score, and what to do about it. */
export function SuggestionCard({ insights, onDraft }: { insights: MobileLeadInsights; onDraft: (() => void) | null }) {
  const colors = useColors();
  const [dismissed, setDismissed] = useState(false);
  const step = insights.nextStep;
  if (!step || dismissed) return null;
  return (
    <GroupedSection>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardLabel}>
            <Glyph name="sparkles" size={17} color={colors.tint} />
            <Text variant="subhead" weight="600" color="tint">Suggested next step</Text>
          </View>
          {insights.score != null ? <Text variant="footnote" color="secondaryLabel">{`Score ${insights.score}/100`}</Text> : null}
        </View>
        <Text variant="body">{step.detail || step.title}</Text>
        <View style={styles.cardButtons}>
          {step.message && onDraft ? <PrimaryButton title="Draft Message" size="inline" grow onPress={onDraft} /> : null}
          <TintedButton title="Not Now" size="inline" grow={!(step.message && onDraft)} onPress={() => setDismissed(true)} />
        </View>
      </View>
    </GroupedSection>
  );
}

/** BEST MATCH · 1 OF 22 AVAILABLE, with the property; opens Property detail. */
export function BestMatch({ match }: { match: NonNullable<MobileLeadInsights["match"]> }) {
  const colors = useColors();
  const best = match.best;
  if (!best) return null;
  return (
    <GroupedSection header={`BEST MATCH · ${match.matched} OF ${match.reviewed} AVAILABLE`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[best.price, best.title, best.reason].filter(Boolean).join(", ")}
        onPress={() => router.push({ pathname: "/property/[propertyId]", params: { propertyId: best.propertyId } })}
        style={({ pressed }) => [styles.match, pressed ? { backgroundColor: colors.rowPressed } : null]}
      >
        <Photo width={64} height={64} radius={10} />
        <View style={styles.matchText}>
          {best.price ? <Text variant="headline">{best.price}</Text> : null}
          <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{best.title}</Text>
          {best.reason ? <Text variant="footnote" color="successText" numberOfLines={1}>{best.reason}</Text> : null}
        </View>
        <Glyph name="chevronRight" size={13} color={colors.chevron} weight="semibold" />
      </Pressable>
    </GroupedSection>
  );
}

/** ACTIVITY: add a note, then the latest history; the footer says when and how the lead arrived. */
export function ActivitySection({ lead, timeline, onAddNote, saving, canNote }: {
  lead: Lead; timeline: MobileLeadDetail["timeline"]; onAddNote: (note: string, done: () => void) => void; saving: boolean; canNote: boolean;
}) {
  const colors = useColors();
  const [note, setNote] = useState("");
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const rows = activityRows(timeline);
  const submit = () => {
    const trimmed = note.trim();
    if (!trimmed || saving) return;
    onAddNote(trimmed, () => setNote(""));
  };
  return (
    <GroupedSection header="ACTIVITY" footer={createdFooter(lead)}>
      {canNote ? (
        <View style={styles.noteRow}>
          <TextInput
            ref={input}
            value={note}
            onChangeText={setNote}
            placeholder="Add a note"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Add a note"
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            onSubmitEditing={submit}
            editable={!saving}
            maxLength={4000}
            style={[type.body, styles.noteInput, { color: colors.label }]}
          />
          {note.trim() ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Save note" onPress={submit} disabled={saving} hitSlop={8} style={({ pressed }) => [styles.noteButton, pressed ? { opacity: PRESSED_OPACITY } : null]}>
              <Text variant="headline" color="tint">Add</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Dictate a note" accessibilityHint="Opens the keyboard; use its microphone to dictate" onPress={() => input.current?.focus()} hitSlop={8} style={styles.noteButton}>
              <Glyph name="mic" size={18} color={colors.secondaryLabel} />
            </Pressable>
          )}
        </View>
      ) : null}
      {rows.map(row => <ListRow key={row.id} title={row.title} subtitle={row.meta} subtitleVariant="footnote" />)}
      {!canNote && rows.length === 0 ? <ListRow title="No activity yet" titleColor="secondaryLabel" /> : null}
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: "center", gap: 4, marginTop: -8 },
  name: { marginTop: 10, textAlign: "center", letterSpacing: -0.28 },
  pairRow: { flexDirection: "row", gap: 24, paddingVertical: 10, paddingHorizontal: 16 },
  stageBlock: { paddingVertical: 12, paddingHorizontal: 16, gap: 10 },
  stageLine: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  shrink: { flexShrink: 1, textAlign: "right" },
  progress: { flexDirection: "row", gap: 3 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  card: { paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardButtons: { flexDirection: "row", gap: 8 },
  match: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  matchText: { flex: 1, minWidth: 0, gap: 1 },
  noteRow: { minHeight: size.rowMin, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 8 },
  noteInput: { flex: 1, minWidth: 0, paddingVertical: 11, lineHeight: undefined },
  noteButton: { minWidth: size.touch, minHeight: size.touch, alignItems: "center", justifyContent: "center" },
});
