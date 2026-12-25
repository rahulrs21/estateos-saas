import { APPROVAL_VIEWS, approvalChange, approvalDecision, seesApprovals, type ApprovalView, type MobileApproval } from "@estateos/shared/mobile";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApprovals, useDecideApproval } from "@/api/approvals";
import { ApiError } from "@/api/client";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { ApprovalCard } from "@/features/approvals/approval-card";
import { useActiveCompany } from "@/features/company/active-company";
import { ask } from "@/lib/ask";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const VIEW_LABELS: Record<ApprovalView, string> = { pending: "Waiting", history: "History" };
const EMPTY: Record<ApprovalView, { title: string; text: string }> = {
  pending: { title: "Nothing Waiting", text: "Workflow steps that need a decision, such as giving a lead to another agent, appear here." },
  history: { title: "No Decisions Yet", text: "Approved, rejected and expired requests appear here." },
};

/** Workflow steps that wait for a person. The server decides who sees and decides them, and applies exactly the change shown. */
export default function ApprovalsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { company } = useActiveCompany();
  const allowed = seesApprovals(company.role);
  const [view, setView] = useState<ApprovalView>("pending");
  const list = useApprovals(company.id, view, allowed);
  const decide = useDecideApproval(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);

  const approvals = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.approvals) ?? []).filter(row => !seen.has(row.id) && Boolean(seen.add(row.id)));
  }, [list.data]);
  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  function approve(approval: MobileApproval) {
    const change = approvalChange(approval);
    ask(
      "Approve this request?",
      change ? `${approval.lead?.fullName ?? "The conversation"} goes from ${change.from} to ${change.to}.` : `“${approval.workflow.name}” continues with its next step.`,
      [
        { text: "Not Now", style: "cancel" },
        {
          text: "Approve", main: true, onPress: () => decide.mutate({ approvalId: approval.id, ...approvalDecision("APPROVED", approval.snapshotHash) }, {
            onSuccess: () => toast(change ? "Approved. The change follows shortly" : "Approved. The workflow continues"),
            onError: error => ask("The decision was not saved", error instanceof ApiError ? error.message : "Try again in a moment."),
          }),
        },
      ],
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Approvals" subtitle="Workflow steps that wait for you" onBack={() => router.back()} />
      <View style={[styles.sheet, groundStyle(colors)]}>
        {!allowed ? (
          <View style={styles.state}>
            <Text variant="title3" color="secondaryLabel">Not Available</Text>
            <Text variant="subhead" color="secondaryLabel" style={styles.center}>Owners, administrators and managers decide workflow approvals.</Text>
          </View>
        ) : (
          <>
            <View style={styles.views} accessibilityRole="tablist">
              {APPROVAL_VIEWS.map(value => <FilterPill key={value} label={VIEW_LABELS[value]} selected={view === value} onPress={() => setView(value)} />)}
            </View>
            <FlashList
              data={approvals}
              keyExtractor={item => item.id}
              extraData={[decide.isPending, decide.variables?.approvalId, now]}
              renderItem={({ item }) => (
                <View style={styles.cardGap}>
                  <ApprovalCard
                    approval={item}
                    now={now}
                    saving={!decide.isPending ? null : decide.variables?.approvalId === item.id ? "this" : "other"}
                    onApprove={approve}
                    onReject={({ id }) => router.push({ pathname: "/approval-reject", params: { approvalId: id } })}
                  />
                </View>
              )}
              contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
              onEndReachedThreshold={0.6}
              onEndReached={() => {
                if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
              }}
              refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
              ListHeaderComponent={<OfflineNote query={list} />}
              ListEmptyComponent={waitsForInternet(list) ? (
                <NoInternet onRetry={() => { void list.refetch(); }} />
              ) : list.isPending ? (
                <ListSkeleton label="Loading approvals" />
              ) : list.isError ? (
                <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "Approvals did not load."}>
                  <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
                </GroupedSection>
              ) : (
                <View style={styles.state}>
                  <Text variant="title3" color="secondaryLabel">{EMPTY[view].title}</Text>
                  <Text variant="subhead" color="secondaryLabel" style={styles.center}>{EMPTY[view].text}</Text>
                </View>
              )}
              ListFooterComponent={list.isFetchingNextPage ? (
                <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
              ) : list.isError && approvals.length ? (
                <GroupedSection footer="The list could not be updated.">
                  <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch()); }} />
                </GroupedSection>
              ) : null}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  views: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: space.screen, paddingTop: 16, paddingBottom: 10 },
  content: { paddingHorizontal: space.screen, paddingTop: 4 },
  cardGap: { marginBottom: 12 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
