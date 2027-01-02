import { DEAL_TYPE_LABELS, formatFileSize } from "@estateos/shared/deals";
import { formatLeadDate } from "@estateos/shared/leads";
import { dealPaperGroups, dealPapersProgress, dealPaperState, isDealPhoto, type MobileDealDetail, type MobileDealFile, type MobileDealPaper } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { forgetPapers, isDealId, useAddDealPapers, useChangeDeal, useDeal, useOpenDealFile } from "@/api/deals";
import { useActionSheet } from "@/components/ui/action-sheet";
import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { paperSources, usePickPapers, type PaperSource } from "@/features/deals/pick-papers";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { ask } from "@/lib/ask";
import { clearPrivateFiles, openWithPhone } from "@/lib/private-files";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/**
 * The papers of a deal: what each stage needs, the files that are in, and those removed. The server
 * sends files only to the responsible agent, owners and administrators, and checks every opening.
 */
export default function DealDocumentsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { dealId = "" } = useLocalSearchParams<{ dealId: string }>();
  const { company } = useActiveCompany();
  const query = useDeal(company.id, dealId);
  const [refreshing, setRefreshing] = useState(false);
  const missing = !isDealId(dealId);
  // Nothing opened here stays on the phone after the member leaves.
  useEffect(() => clearPrivateFiles, []);
  const refresh = async () => {
    setRefreshing(true);
    try { await query.refetch(); } finally { setRefreshing(false); }
  };
  const deal = query.data?.deal;
  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Documents" subtitle={deal ? `${deal.client} · ${DEAL_TYPE_LABELS[deal.type]}` : " "} onBack={() => router.back()} />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing && query.fetchStatus !== "paused"} onRefresh={refresh} enabled={Boolean(deal)} tintColor={colors.secondaryLabel} />}
        >
          <OfflineNote query={query} />
          {query.data ? <Papers data={query.data} companyId={company.id} dealId={dealId} /> : missing || query.isError ? (
            <LoadProblem record="deal" missing={missing} error={query.error} onRetry={() => { void query.refetch(); }} />
          ) : waitsForInternet(query) ? <NoInternet onRetry={() => { void query.refetch(); }} /> : <DetailSkeleton label="Loading the documents" />}
        </ScrollView>
      </View>
    </View>
  );
}

const STATE_GLYPH = { RECEIVED: "checkCircle", NOT_NEEDED: "close", MISSING: "circle", OPTIONAL: "circle" } as const;

function Papers({ data, companyId, dealId }: { data: MobileDealDetail; companyId: string; dealId: string }) {
  const colors = useColors();
  const toast = useToast();
  const { show, sheet } = useActionSheet();
  const change = useChangeDeal(companyId, dealId);
  const add = useAddDealPapers(companyId, dealId);
  const pick = usePickPapers();
  const open = useOpenDealFile(dealId);
  /** The checklist item being added to, or the file being opened. */
  const [busy, setBusy] = useState<string | null>(null);
  const { deal, documents, administers } = data;
  const { received, needed, missing } = dealPapersProgress(documents, deal);
  const locked = busy !== null || change.isPending;

  const save = (path: string, body: Record<string, unknown>, done: string) => {
    if (locked) return;
    change.mutate({ path, body }, {
      onSuccess: () => toast(done),
      onError: error => ask("The documents were not changed", error instanceof ApiError ? error.message : "Try again in a moment."),
    });
  };

  async function addTo(row: MobileDealPaper, source: PaperSource) {
    if (locked) return;
    setBusy(row.item);
    try {
      const papers = await pick(source);
      if (!papers) return;
      try {
        const { added, failed, reason } = await add.mutateAsync({ papers, item: row.item });
        if (!failed) toast(added === 1 ? `${row.name} added` : `${added} files added`);
        else ask(added ? `${added} added, ${failed} not added` : "The document was not added", reason ?? "Try again in a moment.");
      } finally {
        forgetPapers(papers);
      }
    } catch {
      ask("The document was not added", "Try again in a moment.");
    } finally {
      setBusy(null);
    }
  }

  async function openFile(file: MobileDealFile) {
    if (locked) return;
    if (isDealPhoto(file)) { router.push({ pathname: "/deal-photo", params: { dealId, fileId: file.id, name: file.name, title: file.title } }); return; }
    setBusy(file.id);
    try {
      const uri = await open(file.id, file.name);
      await openWithPhone(uri, file.name, file.contentType).catch(() => { throw new ApiError(0, "NO_VIEWER", "This phone has no app that opens PDF files."); });
    } catch (error) {
      ask("The file did not open", error instanceof ApiError ? error.message : "Try again in a moment.");
    } finally {
      setBusy(null);
    }
  }

  const paperMenu = (row: MobileDealPaper) => show({
    title: row.name,
    actions: [
      ...paperSources().map(({ source, label }) => ({ label, onPress: () => { void addTo(row, source); } })),
      ...(row.state === "MISSING" ? [{ label: "Not Needed", onPress: () => router.push({ pathname: "/deal-paper-reason", params: { dealId, item: row.item } }) }] : []),
      ...(row.state === "NOT_NEEDED" ? [{ label: "Needed After All", onPress: () => save("checklist", { needed: true, item: row.item }, "Back on the checklist") }] : []),
    ],
  });
  const fileMenu = (file: MobileDealFile) => show({
    title: file.name,
    actions: [
      { label: "Open", onPress: () => { void openFile(file); } },
      { label: "Remove", destructive: true, onPress: () => save(`documents/${file.id}/remove`, {}, "Document removed. It can be restored under Removed.") },
    ],
  });
  const goneMenu = (file: MobileDealFile, unfinished: boolean) => show({
    title: file.name,
    actions: [
      ...(unfinished ? [] : [{ label: "Restore", onPress: () => save(`documents/${file.id}/restore`, {}, "Document restored") }]),
      ...(administers ? [{ label: "Delete for Good", destructive: true, onPress: () => router.push({ pathname: "/deal-paper-reason", params: { dealId, fileId: file.id } }) }] : []),
    ],
  });

  const fileRow = (file: MobileDealFile, titled: boolean, onPress: () => void) => (
    <ListRow
      key={file.id}
      title={titled ? file.title : file.name}
      subtitle={[titled ? file.name : null, formatFileSize(file.size), file.uploadedBy, formatLeadDate(file.uploadedAt), file.identity ? "ID, openings recorded" : null].filter(Boolean).join(" · ")}
      subtitleVariant="footnote"
      subtitleLines={3}
      leading={busy === file.id ? <ActivityIndicator size="small" color={colors.tint} /> : <Glyph name={isDealPhoto(file) ? "photo" : "doc"} size={18} color={colors.secondaryLabel} />}
      disabled={locked}
      onPress={onPress}
    />
  );
  const active = (file: MobileDealFile, titled: boolean) => fileRow(file, titled, () => { if (file.canRemove) fileMenu(file); else void openFile(file); });

  return (
    <>
      <RichCard title={`${received} of ${needed} received`} symbol="shield">
        <Text variant="subhead" color={missing.length ? "warningText" : "secondaryLabel"}>{missing.length ? `Missing for this stage: ${missing.join(", ")}.` : "Nothing is missing for this stage."}</Text>
      </RichCard>

      {dealPaperGroups(documents).map(group => (
        <RichCard key={group.key} title={group.title}>
          <View style={styles.rows}>
            {group.items.map(row => (
              <View key={row.item}>
                <ListRow
                  title={row.name}
                  subtitle={busy === row.item ? "Adding…" : dealPaperState(row)}
                  subtitleColor={row.state === "MISSING" ? "warningText" : "secondaryLabel"}
                  subtitleVariant="footnote"
                  subtitleLines={3}
                  leading={busy === row.item ? <ActivityIndicator size="small" color={colors.tint} /> : <Glyph name={STATE_GLYPH[row.state]} size={20} color={row.state === "RECEIVED" ? colors.tint : colors.chevron} />}
                  trailing={documents.canOpen ? <Glyph name="plus" size={16} color={colors.tint} /> : undefined}
                  accessory="none"
                  accessibilityHint={documents.canOpen ? "Adds a file or changes whether it is needed" : undefined}
                  disabled={documents.canOpen && locked}
                  onPress={documents.canOpen ? () => paperMenu(row) : undefined}
                />
                {row.files.length ? <View style={styles.files}>{row.files.map(file => active(file, false))}</View> : null}
              </View>
            ))}
          </View>
        </RichCard>
      ))}

      {documents.canOpen ? (
        <RichCard title="Other Documents">
          {documents.others.length ? <View style={styles.rows}>{documents.others.map(file => active(file, true))}</View> : null}
          <TintedButton title="Add Another Document" size="inline" disabled={locked} onPress={() => router.push({ pathname: "/deal-paper-other", params: { dealId } })} />
        </RichCard>
      ) : null}

      {documents.removed.length ? (
        <RichCard title={`Removed (${documents.removed.length})`}>
          <View style={styles.rows}>{documents.removed.map(file => fileRow(file, true, () => goneMenu(file, false)))}</View>
        </RichCard>
      ) : null}

      {documents.unfinished.length ? (
        <RichCard title="Stopped Halfway">
          <Text variant="footnote" color="secondaryLabel">These uploads or deletions did not finish. Delete them to finish.</Text>
          <View style={styles.rows}>{documents.unfinished.map(file => fileRow(file, true, () => goneMenu(file, true)))}</View>
        </RichCard>
      ) : null}

      <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>
        {documents.canOpen
          ? "PDF or photo, up to 20 MB. Only the responsible agent, owners and administrators can open these files. Files are not scanned for viruses."
          : "Only the responsible agent, owners and administrators can open the files."}
      </Text>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  rows: { marginHorizontal: -space.rowHorizontal },
  files: { paddingLeft: 24 },
  footnote: { paddingHorizontal: 8 },
});
