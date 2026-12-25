import type { MobileInventoryItem, MobileLeadSummary } from "@estateos/shared/mobile";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { useContacts } from "@/api/contacts";
import { useInventory } from "@/api/inventory";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { TintedButton } from "@/components/ui/buttons";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { PressScale } from "@/components/ui/press-scale";
import { useQuickLook } from "@/components/ui/quick-look";
import { ListSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/states";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { ContactRowCard } from "@/features/contacts/contact-parts";
import { InventoryRow } from "@/features/inventory/inventory-parts";
import { inventoryQuickActions } from "@/features/inventory/inventory-quick-look";
import { LeadCard } from "@/features/leads/lead-card";
import { openLeadFromCard } from "@/features/leads/lead-transition";
import { leadQuickActions } from "@/features/leads/swipeable-lead-card";
import { RecentSearchChips } from "@/features/search/recent-search-chips";
import { useRecentSearches } from "@/features/search/recent-searches";
import {
  nothingFound, propertySearch, SEARCH_KINDS, SEARCH_MAX, SEARCH_MIN, searchListItems,
  type SearchKind, type SearchListItem, type SearchScopeChoice, type SearchSource, type SearchSources,
} from "@/features/search/search-model";
import { useDebounced } from "@/lib/use-debounced";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

interface PagedQuery<P> {
  data: { pages: P[] } | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  fetchStatus?: string;
  isPlaceholderData?: boolean;
}

/** What one list answered, with repeats across pages removed. A 403 means this member has no such list. */
function sourceOf<P extends { total: number }, T extends { id: string }>(query: PagedQuery<P>, itemsOf: (page: P) => T[], fallback: string): SearchSource<T> {
  if (waitsForInternet(query)) return { items: [], total: null, loading: false, error: OFFLINE_MESSAGE, hidden: false };
  const seen = new Set<string>();
  const hidden = query.isError && query.error instanceof ApiError && query.error.status === 403;
  return {
    items: hidden ? [] : (query.data?.pages.flatMap(itemsOf) ?? []).filter(item => !seen.has(item.id) && Boolean(seen.add(item.id))),
    total: query.data?.pages[0]?.total ?? null,
    loading: query.isPending,
    error: query.isError && !hidden ? (query.error instanceof ApiError ? query.error.message : fallback) : null,
    hidden,
  };
}

/**
 * One search across leads, contacts and properties, opened from Today. All shows the first few of
 * each; a pill (or See All) shows everything of one kind. What each member can find is the server's
 * decision, the same as in the lists themselves.
 */
export default function SearchScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const { terms: recentTerms, remember, clear: clearRecent } = useRecentSearches(company.id, "all");
  const quickLook = useQuickLook();
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<SearchScopeChoice>("all");
  const [now] = useState(() => new Date());
  const search = useDebounced(text.trim());
  // Clearing the field clears the answers at once, without waiting for the pause.
  const ready = search.length >= SEARCH_MIN && text.trim().length >= SEARCH_MIN;

  const leadFilters = useMemo(() => ({ ...NO_LEAD_FILTERS, search }), [search]);
  const propertyFilters = useMemo(() => propertySearch(search), [search]);
  const leads = useLeadList(company.id, leadFilters, ready);
  const contacts = useContacts(company.id, search, ready);
  const properties = useInventory(company.id, propertyFilters, ready);
  const queries = { leads, contacts, properties };

  const sources: SearchSources = {
    leads: sourceOf(leads, page => page.leads, "The leads did not load."),
    contacts: sourceOf(contacts, page => page.contacts, "The contacts did not load."),
    properties: sourceOf(properties, page => page.items, "The properties did not load."),
  };
  // Nothing asked for can be answered without internet: one message, not one for each kind.
  const asked = choice === "all" ? SEARCH_KINDS.map(({ kind }) => queries[kind]) : [queries[choice]];
  const waiting = ready && asked.every(waitsForInternet);
  const items = ready && !waiting ? searchListItems(choice, sources) : [];
  const shown = choice === "all" ? null : queries[choice];
  const loadingOne = choice !== "all" && sources[choice].loading;

  const used = useCallback(() => { if (search.length >= SEARCH_MIN) remember(search); }, [search, remember]);
  const openLead = useCallback((leadId: string) => { used(); openLeadFromCard(leadId); }, [used]);
  const openContact = useCallback((contactId: string) => { used(); router.push({ pathname: "/contact/[contactId]", params: { contactId } }); }, [used]);
  const openProperty = useCallback((propertyId: string) => { used(); router.push({ pathname: "/property/[propertyId]", params: { propertyId } }); }, [used]);
  const { open: openQuickLook } = quickLook;
  const peekLead = useCallback((lead: MobileLeadSummary) => {
    Keyboard.dismiss();
    openQuickLook({ preview: <LeadCard lead={lead} now={now} onPress={() => undefined} />, actions: leadQuickActions(lead, openLead) });
  }, [openQuickLook, openLead, now]);
  const peekProperty = useCallback((item: MobileInventoryItem) => {
    Keyboard.dismiss();
    openQuickLook({ preview: <InventoryRow item={item} onPress={() => undefined} />, actions: inventoryQuickActions(item, openProperty) });
  }, [openQuickLook, openProperty]);

  const retry = (kind: SearchKind) => { void queries[kind].refetch(); };
  const renderItem = ({ item }: { item: SearchListItem }) => {
    switch (item.type) {
      case "header": return <SectionHead title={item.title} total={item.total} onSeeAll={item.more ? () => setChoice(item.kind) : null} />;
      case "loading": return <View style={styles.cardGap}><ListSkeleton label={`Searching ${item.kind}`} count={1} /></View>;
      case "error": return (
        <GroupedSection footer={item.message}>
          <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => retry(item.kind)} />
        </GroupedSection>
      );
      case "lead": return <View style={styles.cardGap}><LeadCard lead={item.lead} now={now} onPress={openLead} onLongPress={peekLead} /></View>;
      case "contact": return <View style={styles.cardGap}><ContactRowCard contact={item.contact} onPress={openContact} /></View>;
      case "property": return <View style={styles.cardGap}><InventoryRow item={item.property} onPress={openProperty} onLongPress={peekProperty} /></View>;
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Search" onBack={() => router.back()}>
        <HeroSearch
          autoFocus
          value={text}
          onChangeText={setText}
          maxLength={SEARCH_MAX}
          placeholder="Leads, contacts, properties"
          accessibilityLabel="Search leads, contacts and properties"
          onSubmitEditing={() => remember(text)}
        />
      </HeroHeader>
      <View style={[styles.sheet, groundStyle(colors)]}>
        <FlashList
          data={items}
          keyExtractor={item => item.key}
          getItemType={item => item.type}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (shown?.hasNextPage && !shown.isFetchingNextPage && !shown.isError) void shown.fetchNextPage();
          }}
          ListHeaderComponent={ready ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.pillScroll} contentContainerStyle={styles.pills} accessibilityRole="tablist" accessibilityLabel="What to search">
              <FilterPill label="All" selected={choice === "all"} onPress={() => setChoice("all")} />
              {SEARCH_KINDS.filter(({ kind }) => !sources[kind].hidden).map(({ kind, title }) => (
                <FilterPill key={kind} label={title} count={sources[kind].total ?? undefined} selected={choice === kind} onPress={() => setChoice(kind)} />
              ))}
            </ScrollView>
          ) : <RecentSearchChips terms={recentTerms} onPick={setText} onClear={clearRecent} />}
          ListEmptyComponent={!ready ? (
            <EmptyState icon="search" title="Search Everything" message="Find a lead or contact by name, phone or email, or a property by reference, project or area." />
          ) : waiting ? (
            <NoInternet onRetry={() => { for (const query of asked) void query.refetch(); }} />
          ) : loadingOne ? (
            <ListSkeleton label={`Searching ${choice}`} />
          ) : nothingFound(choice, sources) ? (
            <EmptyState
              icon="search"
              title="No Results"
              message={`Nothing matches “${search}”. Check the spelling, or try part of a name, number or reference.`}
              action={choice === "all" ? undefined : <TintedButton title="Search Everything" size="inline" onPress={() => setChoice("all")} />}
            />
          ) : null}
          ListFooterComponent={shown?.isFetchingNextPage ? <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View> : null}
        />
      </View>
      {quickLook.sheet}
    </View>
  );
}

/** "Leads 12" and, when there are more than shown, See All. */
function SectionHead({ title, total, onSeeAll }: { title: string; total: number | null; onSeeAll: (() => void) | null }) {
  return (
    <View style={styles.head}>
      <Text variant="title3" accessibilityRole="header" accessibilityLabel={total == null ? title : `${title}, ${total}`}>
        {title}
        {total == null ? null : <Text variant="title3" color="secondaryLabel">{`  ${total.toLocaleString("en-GB")}`}</Text>}
      </Text>
      {onSeeAll ? (
        <PressScale accessibilityRole="button" accessibilityLabel={`See all ${title.toLowerCase()}`} onPress={onSeeAll} style={styles.seeAll}>
          <Text variant="subhead" weight="600" color="tint">See All</Text>
        </PressScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 18 },
  // The pills scroll to the screen edges, not the list's padding, so the last one is not cut off mid-word.
  pillScroll: { marginHorizontal: -space.screen, marginBottom: 10 },
  pills: { gap: 8, paddingHorizontal: space.screen },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, paddingHorizontal: 4 },
  seeAll: { minHeight: 44, justifyContent: "center" },
  cardGap: { marginBottom: 10 },
  footer: { paddingVertical: 20 },
});
