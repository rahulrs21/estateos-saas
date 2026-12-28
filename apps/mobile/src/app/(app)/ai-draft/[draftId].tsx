import {
  AUDIENCE_LABELS, asAudience, asTone, CONTENT_CATALOG, draftChecks, draftLocales, draftParts, LANGUAGE_LABELS, purposeLabel, SOURCE_LABELS, STATUS_LABELS, statusChanges, TONE_LABELS, VERSION_KIND_LABELS,
  type ContentLocale, type DraftAnswer, type DraftSource, type StatusChange,
} from "@estateos/shared/content";
import { canonicalUuid, formatLeadDate } from "@estateos/shared/leads";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useChangeDraft, useDeleteDraft, useDraft } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import { isLeadId } from "@/api/leads";
import { AiList } from "@/components/ui/ai-text";
import { TintedButton } from "@/components/ui/buttons";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { CardRow, ChoicePills } from "@/components/ui/rich-form";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { DraftParts } from "@/features/ai-content/draft-parts";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { ask } from "@/lib/ask";
import { compactTime } from "@/lib/dates";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const LOCALES = [{ value: "en", label: "English" }, { value: "ar", label: "Arabic" }] as const;
const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);
const share = (message: string) => { Share.share({ message }).catch(() => undefined); };

/** One draft: its text to read and share, what to check first, its status, and its earlier versions. */
export default function DraftScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { draftId = "" } = useLocalSearchParams<{ draftId: string }>();
  const { company } = useActiveCompany();
  const detail = useDraft(company.id, draftId);
  const draft = detail.data?.draft;
  const [picked, setPicked] = useState<ContentLocale>("en");
  const [refreshing, setRefreshing] = useState(false);
  const locales = draft ? draftLocales(draft) : [];
  const locale = locales.includes(picked) ? picked : locales[0] ?? "en";
  const content = draft?.contentData.content[locale];
  const missing = !isLeadId(draftId);

  const refresh = async () => {
    setRefreshing(true);
    try { await detail.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title={draft ? CONTENT_CATALOG[draft.contentType].label : "Draft"}
        titleLines={2}
        subtitle={draft ? purposeLabel(draft) : " "}
        onBack={() => router.back()}
        actions={draft && content ? (
          <>
            <HeroButton symbol="share" label="Share the draft" onPress={() => share(draftParts(draft.contentType, content).map(part => part.text).join("\n\n"))} />
            {draft.status === "ARCHIVED" ? null : <HeroButton symbol="compose" label="Edit the draft" onPress={() => router.push({ pathname: "/ai-draft-edit", params: { draftId, locale } })} />}
          </>
        ) : undefined}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing && detail.fetchStatus !== "paused"} onRefresh={refresh} enabled={Boolean(draft)} tintColor={colors.secondaryLabel} />}
        >
          <OfflineNote query={detail} />
          {draft && detail.data ? (
            <>
              <RichCard title={STATUS_LABELS[draft.status]} symbol={draft.status === "APPROVED" ? "checkCircle" : "doc"} accessory={<Text variant="footnote" color="secondaryLabel">{`Version ${draft.versionCount}`}</Text>}>
                <Text variant="headline">{draft.title}</Text>
                <Text variant="footnote" color="secondaryLabel">
                  {[LANGUAGE_LABELS[draft.language], toneLabel(draft.tone), audienceLabel(draft.audience), !draft.isMine && draft.createdBy ? `By ${draft.createdBy}` : null].filter(Boolean).join(" · ")}
                </Text>
                <Text variant="subhead">
                  {`Check every detail before you use this draft. It was written from records read ${draft.validation.factsReadAt ? `on ${formatLeadDate(draft.validation.factsReadAt, true)}` : "earlier"}, and prices or availability may have changed.${draft.status === "APPROVED" ? " Approved means inside your company only." : ""}`}
                </Text>
              </RichCard>
              {locales.length > 1 ? <ChoicePills label="Language" options={LOCALES} value={locale} onChange={setPicked} /> : null}
              {content ? <DraftParts type={draft.contentType} locale={locale} content={content} onShare={part => share(part.text)} /> : null}
              <Below answer={detail.data} companyId={company.id} />
            </>
          ) : missing || detail.isError ? (
            <LoadProblem record="draft" missing={missing} error={detail.error} onRetry={() => { void detail.refetch(); }} />
          ) : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading the draft" />}
        </ScrollView>
      </View>
    </View>
  );
}

const toneLabel = (value: string) => { const tone = asTone(value); return tone ? TONE_LABELS[tone] : null; };
const audienceLabel = (value: string) => { const audience = asAudience(value); return audience && audience !== "GENERAL" ? AUDIENCE_LABELS[audience] : null; };

/** Where a source record opens on the phone. Listings have their page on the web only. */
function openSource({ kind, id }: DraftSource) {
  const recordId = canonicalUuid(id);
  switch (kind) {
    case "lead": return () => router.push({ pathname: "/lead/[leadId]", params: { leadId: recordId } });
    case "property": return () => router.push({ pathname: "/property/[propertyId]", params: { propertyId: recordId } });
    case "project": return () => router.push({ pathname: "/project/[projectId]", params: { projectId: recordId } });
    case "developer": return () => router.push({ pathname: "/developer/[developerId]", params: { developerId: recordId } });
    case "listing": return undefined;
  }
}

function Below({ answer: { draft, versions }, companyId }: { answer: DraftAnswer; companyId: string }) {
  const toast = useToast();
  const change = useChangeDraft(companyId, draft.id);
  const remove = useDeleteDraft(companyId, draft.id);
  const busy = change.isPending || remove.isPending;
  const checks = draftChecks(draft.validation);
  const archived = draft.status === "ARCHIVED";

  const move = ({ to, done }: StatusChange) => change.mutate({ action: "status", expectedRevision: draft.revision, status: to }, {
    onSuccess: () => toast(done),
    onError: error => ask("The draft was not changed", reason(error, "Try again in a moment.")),
  });
  const confirmDelete = () => ask("Delete this draft?", `The draft and ${draft.versionCount === 1 ? "its version" : `all ${draft.versionCount} versions`} are deleted for good. Archive it instead if you may need it later.`, [
    { text: "Cancel", style: "cancel" },
    {
      text: "Delete", style: "destructive", onPress: () => remove.mutate(undefined, {
        onSuccess: () => { toast("Draft deleted"); router.back(); },
        onError: error => ask("The draft was not deleted", reason(error, "Try again in a moment.")),
      }),
    },
  ]);

  return (
    <>
      <RichCard title="Check Before Use" symbol="warning">
        {draft.validation.editedAfterGeneration ? <Text variant="footnote" color="secondaryLabel">Edited since it was written. These checks were run again on the edited text.</Text> : null}
        {checks.length ? checks.map(check => <AiList key={check.title} title={check.title} items={check.items} />) : (
          <Text variant="subhead" color="secondaryLabel">No automatic warnings. The checks cannot prove the text is right, so read it before you use it.</Text>
        )}
      </RichCard>

      <RichCard title="Draft" symbol="compose">
        {archived ? null : <TintedButton title="Write a New Version" size="inline" disabled={busy} onPress={() => router.push({ pathname: "/ai-draft-rewrite", params: { draftId: draft.id } })} />}
        {statusChanges(draft).map(item => <CardRow key={item.to} title={item.label} tone="tint" onPress={busy ? undefined : () => move(item)} />)}
        <CardRow title="Delete" tone="destructive" onPress={busy ? undefined : confirmDelete} />
      </RichCard>

      {draft.validation.sources.length ? (
        <RichCard title="Written From" symbol="target">
          {draft.validation.sources.map(source => <CardRow key={`${source.kind}-${source.id}`} title={SOURCE_LABELS[source.kind]} value={source.reference} valueLines={2} onPress={openSource(source)} />)}
        </RichCard>
      ) : null}

      <RichCard title="Versions" symbol="clock">
        {versions.map(version => (
          <CardRow
            key={version.id}
            title={VERSION_KIND_LABELS[version.kind] ?? "Saved"}
            value={`Version ${version.versionNumber} · ${compactTime(version.createdAt)}`}
            accessibilityHint="Opens this version to read or use again"
            onPress={() => router.push({ pathname: "/ai-draft-version", params: { draftId: draft.id, version: String(version.versionNumber) } })}
          />
        ))}
      </RichCard>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
});
