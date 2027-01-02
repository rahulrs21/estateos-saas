import { FOLLOW_UP_SUGGESTIONS, type MeetingSummary, type MobileMeetingDetail } from "@estateos/shared/mobile";
import { StyleSheet, View } from "react-native";

import type { SuggestionDecision } from "@/api/meetings";
import { ActionButton } from "@/components/ui/action-button";
import { AiList } from "@/components/ui/ai-text";
import { TintedButton } from "@/components/ui/buttons";
import { SheetMessage } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import type { AiRequest } from "@/features/leads/lead-ai-cards";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { compactTime } from "@/lib/dates";
import { useColors } from "@/theme";

type Point = MeetingSummary["requirements"][number];
const words = (points: readonly (Point | null)[]) => points.flatMap(point => (point ? [point.verified ? point.text : `${point.text} (not found in the notes)`] : []));

/**
 * What Claude drew from the notes of a held meeting, and the next steps it suggests. Nothing is
 * asked of Claude until the member taps, and nothing it suggests happens until they accept it.
 */
export function MeetingSummaryCard({ meeting, request, deciding, onFollowUp, onDecide }: {
  meeting: MobileMeetingDetail; request: AiRequest; deciding: boolean;
  /** Asks when to follow up, then accepts the suggestion. */
  onFollowUp: (index: number, title: string) => void;
  onDecide: (decision: SuggestionDecision) => void;
}) {
  const colors = useColors();
  if (meeting.status !== "COMPLETED") return null;
  const { summary } = meeting;
  if (!summary && !meeting.canSummarize) return null;
  return (
    <RichCard title="AI Summary" symbol="sparkles" accessory={meeting.summarizedAt ? <Text variant="footnote" color="secondaryLabel">{compactTime(meeting.summarizedAt)}</Text> : null}>
      {summary ? (
        <>
          <AiList title="Reason for the Meeting" items={words([summary.reasonForCall])} />
          <AiList title="Requirements" items={words(summary.requirements)} />
          <AiList title="Locations and Projects" items={words(summary.locations)} />
          <AiList title="Budget" items={words([summary.budget])} />
          <AiList title="Preferences" items={words(summary.preferences)} />
          <AiList title="Questions" items={words(summary.questions)} />
          <AiList title="Agreed" items={words(summary.agreements)} />
          <AiList title="Next Steps" items={words(summary.nextSteps)} />
          {summary.suggestions.length ? <Text variant="footnote" weight="600" color="secondaryLabel" accessibilityRole="header">Suggested Actions</Text> : null}
          {summary.suggestions.map((suggestion, index) => {
            const decision = meeting.decisions[String(index)];
            const followUp = Boolean(meeting.lead) && FOLLOW_UP_SUGGESTIONS.includes(suggestion.kind);
            return (
              <View key={index} style={[styles.suggestion, { backgroundColor: colors.inset }]}>
                <Text variant="subhead" weight="600">{suggestion.title}</Text>
                <Text variant="footnote" color="secondaryLabel">{words([suggestion])[0]}</Text>
                {decision ? <Text variant="footnote" weight="600" color="secondaryLabel">{decision.status === "ACCEPTED" ? "Accepted" : "Dismissed"}</Text> : meeting.canEdit ? (
                  <View style={styles.buttons}>
                    {followUp ? <TintedButton title="Follow Up" size="inline" grow disabled={deciding} onPress={() => onFollowUp(index, suggestion.title)} /> : null}
                    <TintedButton title="Dismiss" size="inline" grow disabled={deciding} onPress={() => onDecide({ index, action: "DISMISS" })} />
                  </View>
                ) : null}
              </View>
            );
          })}
          {summary.limitations ? <Text variant="footnote" color="secondaryLabel">{summary.limitations}</Text> : null}
        </>
      ) : <Text variant="subhead" color="secondaryLabel">What the customer needs, what was agreed and what comes next, from your notes.</Text>}
      {request.error ? <SheetMessage text={request.error} /> : null}
      {!summary ? <ActionButton title="Summarize Notes" busyLabel="Claude is reading" size="inline" tone="quiet" symbol="sparkles" busy={request.busy} onPress={request.run} accessibilityHint="Uses your company's AI allowance" /> : null}
      <Text variant="footnote" color="secondaryLabel">
        {request.busy ? "Reading the notes. This can take up to a minute."
          : summary ? `Asked for by ${meeting.summarizedBy?.displayName ?? "a colleague"}. Check it before you act on it.` : "Uses your company's AI allowance."}
      </Text>
    </RichCard>
  );
}

const styles = StyleSheet.create({
  suggestion: { borderRadius: 14, borderCurve: "continuous", padding: 12, gap: 6 },
  buttons: { flexDirection: "row", gap: 8, marginTop: 4 },
});
