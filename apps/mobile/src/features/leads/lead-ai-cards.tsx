import type { LeadNextAction, MobileLeadAnalysis, MobileLeadInsights } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ActionButton } from "@/components/ui/action-button";
import { AiList } from "@/components/ui/ai-text";
import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { ListRow } from "@/components/ui/list-row";
import { SheetMessage } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { compactTime, dueLabel } from "@/lib/dates";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, size, space } from "@/theme/tokens";

import { RichCard } from "./lead-detail-rich";

export interface AiRequest {
  busy: boolean;
  /** Why the last request failed, in the server's words. */
  error: string | null;
  run: () => void;
}

/** What tapping a suggested action opens; null when the phone has no screen for it. */
export type ActionTarget = (type: LeadNextAction) => (() => void) | null;

/**
 * "AI Summary" on Lead detail: what Claude last wrote about the lead, and a button to write it
 * (again). Nothing is asked of Claude until the member taps, because each one counts against the
 * company's allowance.
 */
export function AiSummaryCard({ insights, request, target }: { insights: MobileLeadInsights; request: AiRequest; target: ActionTarget }) {
  const { analysis, canAnalyze } = insights;
  if (!analysis && !canAnalyze) return null;
  return (
    <RichCard title="AI Summary" symbol="sparkles" accessory={analysis ? <Text variant="footnote" color="secondaryLabel">{compactTime(analysis.createdAt)}</Text> : null}>
      {analysis ? <Analysis analysis={analysis} target={target} /> : (
        <Text variant="subhead" color="secondaryLabel">Where this lead stands, what to do next and what is still worth asking, from its record.</Text>
      )}
      {request.error ? <SheetMessage text={request.error} /> : null}
      {canAnalyze ? (
        <ActionButton title={analysis ? "Update Summary" : "Summarize Lead"} busyLabel="Claude is reading" size="inline" tone="quiet" symbol="sparkles" busy={request.busy} onPress={request.run} accessibilityHint="Uses your company's AI allowance" />
      ) : null}
      <Text variant="footnote" color="secondaryLabel">
        {request.busy ? "Reading the lead. This can take up to a minute." : analysis ? `Asked for by ${analysis.createdBy}. Check it before you act on it.` : "Uses your company's AI allowance."}
      </Text>
    </RichCard>
  );
}

function Analysis({ analysis, target }: { analysis: MobileLeadAnalysis; target: ActionTarget }) {
  const [open, setOpen] = useState(false);
  const colors = useColors();
  const more = Boolean(analysis.questions.length || analysis.properties.length || analysis.caveats.length || analysis.followUp);
  return (
    <>
      {analysis.outdated ? <Text variant="footnote" weight="600" color="overdueText">The lead has changed since this was written.</Text> : null}
      <Text variant="body">{analysis.summary}</Text>
      {analysis.nextActions.length ? (
        <View>
          {analysis.nextActions.slice(0, open ? undefined : 3).map((action, index) => {
            const run = target(action.type);
            return (
              <Pressable
                key={`${index}-${action.title}`}
                accessible
                accessibilityRole={run ? "button" : undefined}
                accessibilityLabel={`${action.title}, ${action.reason}`}
                disabled={!run}
                onPress={run ?? undefined}
                style={({ pressed }) => [styles.action, index ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null, pressed ? styles.pressed : null]}
              >
                <View style={styles.text}>
                  <Text variant="body" weight="600" color={run ? "tint" : "label"}>{action.title}</Text>
                  <Text variant="footnote" color="secondaryLabel">{action.reason}</Text>
                </View>
                {run ? <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {open ? (
        <>
          <AiList title="Next Follow-up" items={analysis.followUp ? [analysis.followUp] : []} />
          <AiList title="Questions to Ask" items={analysis.questions} />
          {analysis.properties.length ? (
            <View>
              <Text variant="footnote" weight="600" color="secondaryLabel" accessibilityRole="header">Properties to Suggest</Text>
              <View style={styles.rows}>
                {analysis.properties.map(property => (
                  <ListRow
                    key={property.propertyId}
                    title={property.title}
                    subtitle={[property.price, property.why].filter(Boolean).join(" · ")}
                    subtitleVariant="footnote"
                    subtitleLines={3}
                    onPress={() => router.push({ pathname: "/property/[propertyId]", params: { propertyId: property.propertyId } })}
                  />
                ))}
              </View>
            </View>
          ) : null}
          <AiList title="Keep in Mind" items={analysis.caveats} />
        </>
      ) : null}
      {more ? <MoreButton open={open} onPress={() => setOpen(!open)} /> : null}
    </>
  );
}

/** The next viewing, with a brief to read on the way: the client's needs, the property's points, what to ask. */
export function ViewingBriefCard({ insights, request, now, onCalendar }: { insights: MobileLeadInsights; request: AiRequest; now: Date; onCalendar: () => void }) {
  const [open, setOpen] = useState(false);
  const { viewing, canAnalyze } = insights;
  if (!viewing) return null;
  const { brief } = viewing;
  return (
    <RichCard title="Next Viewing" symbol="calendar">
      <View>
        <Text variant="headline">{dueLabel(viewing.scheduledAt, now)}</Text>
        <Text variant="subhead" color="secondaryLabel">{viewing.property}</Text>
      </View>
      <TintedButton title="Add to Calendar" size="inline" onPress={onCalendar} accessibilityHint="Opens your phone's calendar" />
      {brief ? (
        <>
          <Text variant="body">{brief.summary}</Text>
          {open ? (
            <>
              <AiList title="What the Client Wants" items={brief.requirements} />
              <AiList title="Property Highlights" items={brief.highlights} />
              <AiList title="Questions to Ask" items={brief.questions} />
              <AiList title="Watch Out For" items={brief.watchOuts} />
            </>
          ) : null}
          <MoreButton open={open} onPress={() => setOpen(!open)} />
        </>
      ) : null}
      {request.error ? <SheetMessage text={request.error} /> : null}
      {canAnalyze ? (
        <ActionButton title={brief ? "Update Brief" : "Prepare with AI"} busyLabel="Claude is reading" size="inline" tone="quiet" symbol="sparkles" busy={request.busy} onPress={request.run} accessibilityHint="Uses your company's AI allowance" />
      ) : null}
      {brief || canAnalyze ? (
        <Text variant="footnote" color="secondaryLabel">
          {request.busy ? "Preparing the brief. This can take up to a minute." : brief ? `Written by AI, ${compactTime(brief.createdAt, now)}. Check it before you act on it.` : "A short brief for this viewing. Uses your company's AI allowance."}
        </Text>
      ) : null}
    </RichCard>
  );
}

function MoreButton({ open, onPress }: { open: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.more, pressed ? styles.pressed : null]}>
      <Text variant="subhead" weight="600" color="tint">{open ? "Show Less" : "Show More"}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  action: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touch, paddingVertical: 10 },
  more: { minHeight: size.touch, justifyContent: "center", alignSelf: "flex-start", marginVertical: -10 },
  pressed: { opacity: PRESSED_OPACITY },
  /** The rows bring their own side padding; the card has it already. */
  rows: { marginHorizontal: -space.rowHorizontal },
});
