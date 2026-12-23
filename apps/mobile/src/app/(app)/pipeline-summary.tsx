import { router } from "expo-router";
import { ActivityIndicator } from "react-native";

import { ApiError } from "@/api/client";
import { usePipelineSummary, useSummarizePipeline } from "@/api/pipeline-summary";
import { AiList } from "@/components/ui/ai-text";
import { ListRow } from "@/components/ui/list-row";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { compactTime } from "@/lib/dates";
import { useColors } from "@/theme";

/**
 * Claude's short read of the pipeline, from the web's AI Sales figures: the member's last one, and
 * a button for a new one. Nothing is written until the member taps.
 */
export default function PipelineSummarySheet() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const summary = usePipelineSummary(company.id);
  const write = useSummarizePipeline(company.id);
  const data = summary.data;
  const latest = data?.latest ?? null;
  const error = write.error ? (write.error instanceof ApiError ? write.error.message : "The summary could not be written. Try again.") : null;

  return (
    <RichSheet
      title="Pipeline Summary"
      subtitle={latest ? `${latest.scope} · ${compactTime(latest.createdAt)}` : "Written by AI from your pipeline's figures"}
      onClose={() => router.back()}
      message={error}
      action={data?.canSummarize ? { title: latest ? "Update Summary" : "Summarize Pipeline", busyLabel: "Reading the pipeline", busy: write.isPending, onPress: () => write.mutate() } : null}
    >
      {latest ? (
        <>
          <RichCard>
            <Text variant="headline">{latest.summary.headline}</Text>
            {latest.unverifiedFigures.length ? (
              <Text variant="footnote" weight="600" color="overdueText">{`Check these figures; they are not in your records: ${latest.unverifiedFigures.join(", ")}`}</Text>
            ) : null}
            <AiList title="What Stands Out" items={latest.summary.observations} />
          </RichCard>
          {latest.summary.suggestedFocus.length ? <RichCard title="Focus This Week" symbol="target"><AiList title="Suggested" items={latest.summary.suggestedFocus} /></RichCard> : null}
          {latest.summary.dataLimitations.length ? <RichCard><AiList title="What This Cannot Show" items={latest.summary.dataLimitations} /></RichCard> : null}
        </>
      ) : data ? (
        <RichCard>
          <Text variant="body">{data.canSummarize ? "See where leads are held up and what to focus on this week." : "AI is off for this workspace, and there is no earlier summary to show."}</Text>
        </RichCard>
      ) : summary.isError ? (
        <RichCard>
          <ListRow
            title="Try Again"
            subtitle={summary.error instanceof ApiError ? summary.error.message : "The summary did not load."}
            subtitleVariant="footnote"
            subtitleLines={3}
            titleColor="tint"
            accessory="none"
            onPress={() => { void summary.refetch(); }}
          />
        </RichCard>
      ) : <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the last summary" />}
      {data?.canSummarize ? <Text variant="footnote" color="secondaryLabel">Uses your company&apos;s AI allowance. Only you see your summaries.</Text> : null}
    </RichSheet>
  );
}
