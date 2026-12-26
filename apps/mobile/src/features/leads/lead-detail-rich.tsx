import type { MobileLeadDetail, MobileLeadInsights } from "@estateos/shared/mobile";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useProperty } from "@/api/inventory";
import { PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { HeroActions, HeroButton } from "@/components/ui/hero-header";
import { useLightStatusBar } from "@/lib/status-bar";
import { usePopover } from "@/components/ui/popover";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { InventoryPhoto } from "@/features/inventory/inventory-parts";
import { MAX_TEXT_SCALE, useLargeText } from "@/lib/text-scale";
import { cardEdge, useColors, useGlass, useScheme } from "@/theme";
import { controlRim, radius, size, inputText } from "@/theme/tokens";

import { HERO_AVATAR, heroInitials } from "./lead-transition";
import { leadRowInitials } from "./leads-model";
import { activityRows, createdFooter, languageName, type PipelineView } from "./lead-detail-model";

type Lead = MobileLeadDetail["lead"];

/** The light shadow under the rich look's cards; none in dark mode, and a lit rim in Liquid Glass. */
function useCardShadow() {
  const dark = useScheme() === "dark";
  return cardEdge(useColors(), dark ? null : styles.shadow);
}

/** A white rounded card with an optional titled header. */
export function RichCard({ title, symbol, accessory, children }: { title?: string; symbol?: SymbolName; accessory?: ReactNode; children: ReactNode }) {
  const colors = useColors();
  const shadow = useCardShadow();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }, shadow]}>
      {title ? (
        <View style={styles.cardHead}>
          {symbol ? <Glyph name={symbol} size={16} color={colors.tint} /> : null}
          <Text variant="subhead" weight="600" accessibilityRole="header" style={styles.flex}>{title}</Text>
          {accessory}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** The green header: back and Edit, the avatar, the name, the stage, and urgency and score chips. */
export function LeadHero({ name, stage, urgent, score, onEdit, onAsk, avatarRef, avatarHidden = false }: {
  name: string; stage: string; urgent: boolean; score: number | null; onEdit: (() => void) | null;
  /** Opens Ask AI about this record. */
  onAsk?: () => void;
  /** For the move from a lead's card (lead-transition): where the avatar lands, and hidden until it does. */
  avatarRef?: RefObject<ComponentRef<typeof View> | null>; avatarHidden?: boolean;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const initials = leadRowInitials(name);
  return (
    <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 8 }]}>
      <View style={styles.heroBar}>
        <HeroButton symbol="back" label="Back" onPress={() => router.back()} />
        {onAsk || onEdit ? (
          <HeroActions>
            {onAsk ? <HeroButton symbol="sparkles" label={`Ask AI about ${name}`} onPress={onAsk} /> : null}
            {onEdit ? <HeroButton symbol="compose" label="Edit" onPress={onEdit} /> : null}
          </HeroActions>
        ) : null}
      </View>
      <View style={styles.heroCenter}>
        <View ref={avatarRef} collapsable={false} style={[styles.heroAvatar, avatarHidden ? styles.hidden : null]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {initials ? <Text allowFontScaling={false} style={[heroInitials, { color: colors.heroEnd }]}>{initials}</Text> : <Glyph name="person" size={40} color={colors.heroEnd} />}
        </View>
        <Text variant="title1" accessibilityRole="header" style={[styles.center, { color: colors.onHero }]}>{name}</Text>
        <View style={styles.heroChips}>
          {stage ? <View style={styles.heroChip}><Text variant="footnote" weight="600" style={{ color: colors.onHero }}>{stage}</Text></View> : null}
          {urgent ? <View style={[styles.heroChip, { backgroundColor: colors.destructive }]}><Text variant="footnote" weight="700" style={{ color: "#FFFFFF" }}>Urgent</Text></View> : null}
          {score != null ? <ScoreChip score={score} onAsk={onAsk} /> : null}
        </View>
      </View>
    </LinearGradient>
  );
}

/** The lead's score. In Liquid Glass it unfolds into what the number is. */
function ScoreChip({ score, onAsk }: { score: number; onAsk?: () => void }) {
  const colors = useColors();
  const glass = useGlass();
  const label = `Score ${score}/100`;
  const { open, popover } = usePopover({
    title: label,
    description: "Worked out by EstateOS rules from this lead's details and activity, not by AI. It is a guide to who to call first.",
    action: onAsk ? { label: "Ask AI About This Lead", onPress: onAsk } : null,
  });
  const text = <Text variant="footnote" weight="600" style={{ color: colors.onHero }}>{label}</Text>;
  if (!glass) return <View style={styles.heroChip}>{text}</View>;
  return (
    <>
      <PressScale accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Explains the score" onPress={open} swellTo={1.06} style={[styles.heroChip, controlRim]}>{text}</PressScale>
      {popover}
    </>
  );
}

/** Round actions under the header, as on the reference's feature row. */
export function LeadActions({ actions }: { actions: { symbol: SymbolName; label: string; accessibilityLabel: string; onPress: (() => void) | null }[] }) {
  const colors = useColors();
  return (
    <View style={styles.actions}>
      {actions.map(action => (
        <PressScale
          key={action.label}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          accessibilityState={{ disabled: !action.onPress }}
          disabled={!action.onPress}
          onPress={action.onPress ?? undefined}
          style={[styles.action, action.onPress ? null : styles.disabled]}
        >
          <View style={[styles.actionCircle, { backgroundColor: colors.circleFill }]}><Glyph name={action.symbol} size={22} color={colors.tint} /></View>
          <Text variant="caption" weight="500">{action.label}</Text>
        </PressScale>
      ))}
    </View>
  );
}

/** One contact line: an icon circle, a small label, the value (in the tint when it calls or writes). */
export function ContactLine({ symbol, label, value, onPress, hint }: { symbol: SymbolName; label: string; value: string; onPress: (() => void) | null; hint?: string }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint={onPress ? hint : undefined}
      disabled={!onPress}
      onPress={onPress ?? undefined}
      style={({ pressed }) => [styles.contactLine, pressed ? styles.pressed : null]}
    >
      <View style={[styles.contactIcon, { backgroundColor: colors.circleFill }]}><Glyph name={symbol} size={16} color={colors.tint} /></View>
      <View style={styles.flex}>
        <Text variant="caption" color="secondaryLabel">{label}</Text>
        <Text variant="body" color={onPress ? "tint" : "label"} >{value}</Text>
      </View>
    </Pressable>
  );
}

export function ContactCard({ lead, onCall, onEmail, onSave }: { lead: Lead; onCall: (() => void) | null; onEmail: (() => void) | null; onSave: () => void }) {
  const language = languageName(lead.preferredLanguage);
  const nothing = !lead.phone && !lead.email && !lead.nationality && !language;
  return (
    <RichCard title="Contact" symbol="person">
      {lead.phone ? <ContactLine symbol="phone" label="mobile" value={lead.phone} onPress={onCall} hint="Calls this number" /> : null}
      {lead.email ? <ContactLine symbol="envelope" label="email" value={lead.email} onPress={onEmail} hint="Writes an email" /> : null}
      {lead.nationality || language ? (
        <Tiles label={[lead.nationality ? `nationality, ${lead.nationality}` : null, language ? `language, ${language}` : null].filter(Boolean).join(", ")}>
          {lead.nationality ? <Tile label="nationality" value={lead.nationality} /> : null}
          {language ? <Tile label="language" value={language} /> : null}
        </Tiles>
      ) : null}
      {nothing ? <Text variant="subhead" color="secondaryLabel">No contact details</Text> : null}
      {lead.phone || lead.email ? <TintedButton title="Save to Phone Contacts" size="inline" onPress={onSave} /> : null}
    </RichCard>
  );
}

/** Tiles beside each other; under each other when text is large, so no word is split. */
export function Tiles({ children, label }: { children: ReactNode; label?: string }) {
  const large = useLargeText();
  return <View style={large ? styles.tilesStacked : styles.tiles} accessible={label ? true : undefined} accessibilityLabel={label}>{children}</View>;
}

/** A small grey tile: label above, value below (requirements, nationality). */
export function Tile({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  const large = useLargeText();
  return (
    <View style={[styles.tile, large ? null : styles.tileShare, { backgroundColor: colors.inset }]}>
      <Text variant="caption" color="secondaryLabel">{label}</Text>
      <Text variant="headline" numberOfLines={large ? undefined : 2}>{value}</Text>
    </View>
  );
}

/** The stage with its progress, tap for every stage, then "Move to …". */
export function PipelineCard({ stage, pipeline, onOpenStages, onAdvance, moving }: {
  stage: string; pipeline: PipelineView; onOpenStages: (() => void) | null; onAdvance: () => void; moving: boolean;
}) {
  const colors = useColors();
  const done = pipeline.steps.filter(step => step.done).length;
  return (
    <RichCard title="Pipeline" symbol="trendUp">
      <Pressable
        disabled={!onOpenStages}
        onPress={onOpenStages ?? undefined}
        accessibilityRole={onOpenStages ? "button" : undefined}
        accessibilityLabel={`Stage, ${stage}${pipeline.steps.length ? `, step ${done} of ${pipeline.steps.length}` : ""}`}
        accessibilityHint={onOpenStages ? "Shows every stage" : undefined}
        style={({ pressed }) => [styles.stageBlock, pressed ? styles.pressed : null]}
      >
        <View style={styles.stageLine}>
          <Text variant="title3" numberOfLines={1} style={styles.flex}>{stage}</Text>
          {pipeline.steps.length ? <Text variant="footnote" color="secondaryLabel">{`${done} of ${pipeline.steps.length}`}</Text> : null}
          {onOpenStages ? <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" /> : null}
        </View>
        {pipeline.steps.length ? (
          <View style={styles.progress}>
            {pipeline.steps.map(step => <View key={step.name} style={[styles.segment, { backgroundColor: step.done ? colors.tint : colors.chartEmpty }]} />)}
          </View>
        ) : null}
      </Pressable>
      {pipeline.next ? <TintedButton title={`Move to ${pipeline.next.name}`} size="inline" onPress={onAdvance} disabled={moving} /> : null}
    </RichCard>
  );
}

/** REQUIREMENTS as tiles, then the agent (opens Assign for members who may). */
export function RequirementsCard({ rows, agent, onAgent }: { rows: { label: string; value: string }[]; agent: string; onAgent: (() => void) | null }) {
  const large = useLargeText();
  const colors = useColors();
  return (
    <RichCard title="Requirements" symbol="target">
      <View style={styles.grid}>
        {rows.map(row => <View key={row.label} style={large ? styles.gridRow : styles.gridCell}><Tile label={row.label} value={row.value} /></View>)}
      </View>
      <Pressable
        disabled={!onAgent}
        onPress={onAgent ?? undefined}
        accessibilityRole={onAgent ? "button" : undefined}
        accessibilityLabel={`Agent, ${agent}`}
        style={({ pressed }) => [styles.agent, { borderTopColor: colors.separator }, pressed ? styles.pressed : null]}
      >
        <Text variant="body" style={styles.flex}>Agent</Text>
        <Text variant="body" color="secondaryLabel">{agent}</Text>
        {onAgent ? <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" /> : null}
      </Pressable>
    </RichCard>
  );
}

/** The AI suggestion on a soft mint card. */
export function SuggestionCard({ insights, onDraft }: { insights: MobileLeadInsights; onDraft: (() => void) | null }) {
  const colors = useColors();
  const large = useLargeText();
  const [dismissed, setDismissed] = useState(false);
  const step = insights.nextStep;
  if (!step || dismissed) return null;
  const draftable = step.message && onDraft;
  return (
    <LinearGradient colors={[colors.softStart, colors.softEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, cardEdge(colors, null)]}>
      <View style={styles.cardHead}>
        <View style={[styles.sparkle, { backgroundColor: colors.tint }]}><Glyph name="sparkles" size={14} color={colors.onTint} /></View>
        <Text variant="subhead" weight="600" color="tint" style={styles.flex}>Suggested next step</Text>
        {insights.score != null && !large ? <Text variant="footnote" color="secondaryLabel">{`Score ${insights.score}/100`}</Text> : null}
      </View>
      <Text variant="body">{step.detail || step.title}</Text>
      <View style={styles.buttons}>
        {draftable ? <PrimaryButton title="Draft Message" size="inline" grow onPress={onDraft} /> : null}
        <TintedButton title="Not Now" size="inline" grow={!draftable} onPress={() => setDismissed(true)} style={{ backgroundColor: colors.surface }} />
      </View>
    </LinearGradient>
  );
}

/** The property's cover. The match itself names no photo, so it comes from the property, which then also opens at once. */
function MatchPhoto({ propertyId }: { propertyId: string }) {
  const { company } = useActiveCompany();
  const property = useProperty(company.id, propertyId);
  return <InventoryPhoto mediaId={property.data?.property.photoIds[0] ?? null} width={72} height={72} radius={14} />;
}

/** BEST MATCH · 1 OF 22 AVAILABLE, as a photo row that opens the property. */
export function BestMatchCard({ match }: { match: NonNullable<MobileLeadInsights["match"]> }) {
  const colors = useColors();
  const best = match.best;
  if (!best) return null;
  return (
    <RichCard title={`BEST MATCH · ${match.matched} OF ${match.reviewed} AVAILABLE`} symbol="building">
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={[best.price, best.title, best.reason].filter(Boolean).join(", ")}
        onPress={() => router.push({ pathname: "/property/[propertyId]", params: { propertyId: best.propertyId } })}
        style={styles.match}
      >
        <MatchPhoto propertyId={best.propertyId} />
        <View style={styles.flex}>
          {best.price ? <Text variant="headline">{best.price}</Text> : null}
          <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{best.title}</Text>
          {best.reason ? <Text variant="footnote" weight="600" color="successText" numberOfLines={1}>{best.reason}</Text> : null}
        </View>
        <View style={[styles.arrow, { backgroundColor: colors.circleFill }]}><Glyph name="arrowRight" size={14} color={colors.tint} weight="semibold" /></View>
      </PressScale>
    </RichCard>
  );
}

/** Notes and history as a timeline; the footer says when and how the lead arrived. */
export function ActivityCard({ lead, timeline, onAddNote, saving, canNote }: {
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
    <RichCard title="Activity" symbol="clock">
      {canNote ? (
        <View style={[styles.noteBox, { backgroundColor: colors.inset }]}>
          <TextInput
            maxFontSizeMultiplier={MAX_TEXT_SCALE}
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
            style={[inputText, styles.noteInput, { color: colors.label }]}
          />
          {note.trim() ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Save note" onPress={submit} disabled={saving} hitSlop={8} style={[styles.noteSend, { backgroundColor: colors.tint }]}>
              <Glyph name="arrowUp" size={15} color={colors.onTint} weight="bold" />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Dictate a note" accessibilityHint="Opens the keyboard; use its microphone to dictate" onPress={() => input.current?.focus()} hitSlop={8} style={styles.noteMic}>
              <Glyph name="mic" size={18} color={colors.secondaryLabel} />
            </Pressable>
          )}
        </View>
      ) : null}
      {rows.length ? (
        <View>
          {rows.map((row, index) => (
            <View key={row.id} style={styles.event} accessible accessibilityLabel={`${row.title}, ${row.meta}`}>
              <View style={styles.rail}>
                <View style={[styles.eventDot, { backgroundColor: index === 0 ? colors.tint : colors.chevron }]} />
                {index < rows.length - 1 ? <View style={[styles.eventLine, { backgroundColor: colors.separator }]} /> : null}
              </View>
              <View style={[styles.flex, styles.eventText]}>
                <Text variant="body">{row.title}</Text>
                <Text variant="footnote" color="secondaryLabel">{row.meta}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : canNote ? null : <Text variant="subhead" color="secondaryLabel">No activity yet</Text>}
      <Text variant="footnote" color="secondaryLabel">{createdFooter(lead)}</Text>
    </RichCard>
  );
}

/** The pinned bottom bar: "Schedule Follow-up" on the green gradient, and More beside it. */
export function LeadBottomBar({ onFollowUp, onMore }: { onFollowUp: () => void; onMore: (() => void) | null }) {
  const colors = useColors();
  const glass = useGlass();
  const large = useLargeText();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + 12 }, glass ? null : { backgroundColor: colors.groupedBackground }]}>
      {/* Over coloured light a flat bar would show as a strip, so the page fades out under the buttons. */}
      {glass ? <LinearGradient pointerEvents="none" colors={[`${colors.groupedBackground}00`, colors.groupedBackground]} locations={[0, 0.5]} style={styles.barFade} /> : null}
      <PressScale scaleTo={0.98} swellTo={1.02} accessibilityRole="button" accessibilityLabel="Schedule Follow-up" onPress={onFollowUp} style={styles.flex}>
        <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cta, glass ? controlRim : null]}>
          <View style={styles.flex}>
            <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: colors.onHero }}>Schedule Follow-up</Text>
            {/* The bar floats over the page, so with large text it keeps to one line. */}
            {large ? null : <Text variant="footnote" style={{ color: colors.onHeroMuted }}>A call, a viewing or a reminder</Text>}
          </View>
          <View style={styles.ctaArrow}><Glyph name="arrowRight" size={16} color={colors.heroEnd} weight="semibold" /></View>
        </LinearGradient>
      </PressScale>
      {onMore ? (
        <PressScale accessibilityRole="button" accessibilityLabel="More actions" onPress={onMore} swellTo={1.08} style={[styles.more, { backgroundColor: colors.surface }, cardEdge(colors, null)]}>
          <Glyph name="more" size={20} color={colors.label} />
        </PressScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: "center" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  card: { borderRadius: radius.photoCard, borderCurve: "continuous", padding: 16, gap: 14 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  hero: { paddingHorizontal: 16, paddingBottom: 48 },
  heroBar: { flexDirection: "row", justifyContent: "space-between" },
  heroCenter: { alignItems: "center", gap: 8, marginTop: 4 },
  hidden: { opacity: 0 },
  heroAvatar: { width: HERO_AVATAR, height: HERO_AVATAR, borderRadius: HERO_AVATAR / 2, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  heroChips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
  heroChip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "rgba(255,255,255,0.18)" },
  actions: { flexDirection: "row", justifyContent: "space-around" },
  action: { alignItems: "center", gap: 6, minWidth: 64 },
  actionCircle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  contactLine: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touch },
  contactIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  tiles: { flexDirection: "row", gap: 10 },
  tilesStacked: { gap: 10 },
  tileShare: { flex: 1 },
  tile: { borderRadius: 14, padding: 12, gap: 2 },
  stageBlock: { gap: 10 },
  stageLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  progress: { flexDirection: "row", gap: 4 },
  segment: { flex: 1, height: 6, borderRadius: 3 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 },
  gridRow: { width: "100%", padding: 5 },
  gridCell: { width: "50%", padding: 5 },
  agent: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: size.touch, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  sparkle: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  buttons: { flexDirection: "row", gap: 8 },
  match: { flexDirection: "row", alignItems: "center", gap: 12 },
  arrow: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  noteBox: { flexDirection: "row", alignItems: "center", borderRadius: 22, paddingLeft: 16, paddingRight: 4, minHeight: 44 },
  noteInput: { flex: 1, minWidth: 0, paddingVertical: 10 },
  noteSend: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", margin: 5 },
  noteMic: { width: size.touch, height: size.touch, alignItems: "center", justifyContent: "center" },
  event: { flexDirection: "row", gap: 12 },
  rail: { width: 12, alignItems: "center" },
  eventDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  eventLine: { flex: 1, width: 2, marginTop: 4 },
  eventText: { paddingBottom: 14 },
  barFade: { position: "absolute", top: -28, right: 0, bottom: 0, left: 0 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10, paddingHorizontal: 16 },
  cta: { borderRadius: 22, paddingVertical: 14, paddingLeft: 20, paddingRight: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  ctaArrow: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  more: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
});
