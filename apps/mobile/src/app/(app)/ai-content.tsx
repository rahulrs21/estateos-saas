import { CONTENT_CATALOG, DRAFT_VIEW_LABELS, DRAFT_VIEWS, LANGUAGE_LABELS, purposeLabel, STATUS_LABELS, type DraftSummary, type DraftView } from "@estateos/shared/content";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useContentStatus, useDrafts } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import { TintedButton } from "@/components/ui/buttons";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { PressScale } from "@/components/ui/press-scale";
import { ChoicePills } from "@/components/ui/rich-form";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { compactTime } from "@/lib/dates";
import { useDebounced } from "@/lib/use-debounced";
import { cardEdge, groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const SCOPES = [{ value: "MINE", label: "My Drafts" }, { value: "COMPANY", label: "Whole Company" }] as const;
const write = () => router.push("/ai-content-new");

/** The drafts Claude wrote for the member; owners and administrators can also see the whole company's. */
export default function ContentDraftsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const [text, setText] = useState("");
  const search = useDebounced(text.trim());
  const [view, setView] = useState<DraftView>("ACTIVE");
  const [scope, setScope] = useState<"MINE" | "COMPANY">("MINE");
  const filters = useMemo(() => ({ search, view, scope }), [search, view, scope]);
  const list = useDrafts(company.id, filters);
  const status = useContentStatus(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const waiting = waitsForInternet(list);

  const drafts = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.drafts) ?? []).filter(draft => !seen.has(draft.id) && Boolean(seen.add(draft.id)));
  }, [list.data]);
  const renderItem = useCallback(({ item }: { item: DraftSummary }) => <View style={styles.cardGap}><DraftRow draft={item} /></View>, []);
  const refresh = async () => {
    setRefreshing(true);
    try { await Promise.all([list.refetch(), status.refetch()]); } finally { setRefreshing(false); }
  };
  const off = status.data?.enabled === false;
  const filtered = Boolean(search) || view !== "ACTIVE";

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="AI Content" subtitle="Drafts to check before you use them" onBack={() => router.back()} actions={off ? undefined : <HeroButton symbol="plus" label="Write a new draft" onPress={write} />}>
        <HeroSearch value={text} onChangeText={setText} placeholder="Search drafts" accessibilityLabel="Search drafts by title" />
      </HeroHeader>
      <View style={[styles.sheet, groundStyle(colors)]}>
        <View style={styles.filters}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.views} accessibilityRole="tablist">
            {DRAFT_VIEWS.map(value => <FilterPill key={value} label={DRAFT_VIEW_LABELS[value]} selected={view === value} onPress={() => setView(value)} />)}
          </ScrollView>
          {list.data?.pages[0]?.canViewCompany ? <View style={styles.scope}><ChoicePills label="Whose drafts" options={SCOPES} value={scope} onChange={setScope} /></View> : null}
        </View>
        <FlashList
          data={waiting ? [] : drafts}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={(
            <>
              <OfflineNote query={list} />
              {off ? <Text variant="footnote" color="secondaryLabel" style={styles.note}>{`${status.data?.message ?? "AI is off for this workspace."} Saved drafts stay available.`}</Text> : null}
            </>
          )}
          ListEmptyComponent={waiting ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label="Loading drafts" />
          ) : list.isError ? (
            <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The drafts did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
            </GroupedSection>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{filtered ? "No Matching Drafts" : "No Drafts Yet"}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>
                {filtered ? "Try another search or status." : "Claude can write listing descriptions, messages, emails, posts, ads and proposals from your records."}
              </Text>
              {filtered || off ? null : <TintedButton title="Write with AI" size="inline" onPress={write} />}
            </View>
          )}
          ListFooterComponent={list.isFetchingNextPage ? (
            <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
          ) : list.isError && drafts.length ? (
            <GroupedSection footer="More drafts did not load.">
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.fetchNextPage(); }} />
            </GroupedSection>
          ) : null}
        />
      </View>
    </View>
  );
}

function DraftRow({ draft }: { draft: DraftSummary }) {
  const colors = useColors();
  const what = purposeLabel(draft);
  const type = CONTENT_CATALOG[draft.contentType].label;
  const kind = [type, what === type ? null : what].filter(Boolean).join(" · ");
  const line = [STATUS_LABELS[draft.status], LANGUAGE_LABELS[draft.language], !draft.isMine && draft.createdBy ? `By ${draft.createdBy}` : null, compactTime(draft.updatedAt)].filter(Boolean).join(" · ");
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${draft.title}, ${kind}, ${line}`}
      onPress={() => router.push({ pathname: "/ai-draft/[draftId]", params: { draftId: draft.id } })}
      style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, null)]}
    >
      <Text variant="headline" numberOfLines={2}>{draft.title}</Text>
      <Text variant="subhead" color="secondaryLabel" numberOfLines={2}>{kind}</Text>
      <Text variant="footnote" color={draft.status === "APPROVED" ? "successText" : "secondaryLabel"} numberOfLines={2}>{line}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  filters: { paddingTop: 16, paddingBottom: 10, gap: 10 },
  views: { gap: 8, paddingHorizontal: space.screen },
  scope: { paddingHorizontal: space.screen },
  content: { paddingHorizontal: space.screen, paddingTop: 4 },
  cardGap: { marginBottom: 10 },
  card: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 16, gap: 4 },
  note: { marginHorizontal: 4, marginBottom: 10 },
  state: { alignItems: "center", gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
