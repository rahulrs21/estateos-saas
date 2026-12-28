import { VERSION_KIND_LABELS } from "@estateos/shared/content";
import { formatLeadDate } from "@estateos/shared/leads";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useChangeDraft, useDraft, useDraftVersion } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import { TintedButton } from "@/components/ui/buttons";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { DraftParts } from "@/features/ai-content/draft-parts";
import { useActiveCompany } from "@/features/company/active-company";

const close = () => router.back();

/** An earlier version of a draft, to read and to use again. */
export default function DraftVersionScreen() {
  const { draftId = "", version = "" } = useLocalSearchParams<{ draftId: string; version: string }>();
  const { company } = useActiveCompany();
  const toast = useToast();
  const number = Number(version);
  const draft = useDraft(company.id, draftId).data?.draft;
  const detail = useDraftVersion(company.id, draftId, number);
  const change = useChangeDraft(company.id, draftId);
  const [message, setMessage] = useState<string | null>(null);
  const shown = detail.data?.version;
  const content = shown?.contentData.content;

  const use = () => {
    if (!draft) return;
    setMessage(null);
    change.mutate({ action: "restore", expectedRevision: draft.revision, versionNumber: number }, {
      onSuccess: () => { toast(`Version ${number} is now the draft`); close(); },
      onError: error => setMessage(error instanceof ApiError ? error.message : "This version could not be used. Try again."),
    });
  };

  return (
    <RichSheet
      title={`Version ${number || ""}`.trim()}
      subtitle={shown ? [VERSION_KIND_LABELS[shown.kind], formatLeadDate(shown.createdAt, true)].filter(Boolean).join(" · ") : " "}
      onClose={close}
      message={message ?? (detail.isError ? (detail.error instanceof ApiError ? detail.error.message : "This version did not load.") : null)}
      action={shown && draft && draft.status !== "ARCHIVED" ? { title: "Use This Version", busyLabel: "Saving", busy: change.isPending, onPress: use } : null}
    >
      {draft && content ? (
        <>
          <Text variant="headline">{shown.title}</Text>
          {(["en", "ar"] as const).map(locale => content[locale] ? <DraftParts key={locale} type={draft.contentType} locale={locale} content={content[locale]} /> : null)}
        </>
      ) : detail.isError ? <TintedButton title="Try Again" size="inline" onPress={() => { void detail.refetch(); }} />
        : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading the version" />}
    </RichSheet>
  );
}
