import type { LeadStatus } from "@estateos/shared/leads";
import type { MobileLeadList, MobileLeadSummary } from "@estateos/shared/mobile";
import { leadStatusDots, spacing } from "@estateos/shared/tokens";
import { FlashList } from "@shopify/flash-list";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { NO_LEAD_FILTERS, useArchiveLead, useLeadList, type LeadListFilters } from "@/api/leads";
import type { SwipeAction } from "@/components/motion/swipe-row";
import { Button } from "@/design/button";
import { FilterChip } from "@/design/chip";
import { IconButton } from "@/design/icon-button";
import { BrandHeader } from "@/design/brand-header";
import { SearchField } from "@/design/search-field";
import { EmptyState, ErrorState, OfflineBanner } from "@/design/states";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { LeadRow, LeadRowSkeleton } from "@/features/leads/lead-row";
import { callUrl, whatsAppUrl } from "@/lib/contact";

/** Waits until typing pauses before searching, so each keystroke is not a request. */
function useDebounced<T>(value: T, delayMs = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export default function LeadsScreen() {
  const { colors, materials } = useTheme();
  const { company } = useActiveCompany();
  const { filter, at } = useLocalSearchParams<{ filter?: string; at?: string }>();
  const [searchText, setSearchText] = useState("");
  const [choices, setChoices] = useState<Omit<LeadListFilters, "search">>(() => filtersFromLink(filter));
  // A link from Home ("New leads today", "Overdue follow-ups") replaces the filters, each time it is followed.
  const [appliedLink, setAppliedLink] = useState(at);
  if (at !== appliedLink) {
    setAppliedLink(at);
    setChoices(filtersFromLink(filter));
    setSearchText("");
  }
  const search = useDebounced(searchText.trim());
  const filters = useMemo<LeadListFilters>(() => ({ ...choices, search }), [choices, search]);
  const list = useLeadList(company.id, filters);
  const [refreshing, setRefreshing] = useState(false);
  // Rows compare against the moment the data arrived, so every row's "Overdue" and "Yesterday" agree.
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);

  const firstPage: MobileLeadList | undefined = list.data?.pages[0];
  const leads = useMemo(() => {
    const seen = new Set<string>();
    // A lead created while scrolling can shift later pages by one; never show it twice.
    return (list.data?.pages.flatMap(page => page.leads) ?? []).filter(lead => !seen.has(lead.id) && Boolean(seen.add(lead.id)));
  }, [list.data]);
  const filtered = Boolean(filters.search || filters.status || filters.assignedTo || filters.overdue || filters.createdToday);

  const openLead = useCallback((id: string) => router.push({ pathname: "/leads/[leadId]", params: { leadId: id } }), []);
  const archive = useArchiveLead(company.id);
  const role = firstPage?.role ?? company.role;

  // Swipe right to call or WhatsApp; swipe left to assign (owners, admins and managers) or archive
  // (owners and administrators). This only decides what is offered; the server checks every change.
  const swipeFor = useCallback((lead: MobileLeadSummary): { left: SwipeAction[]; right: SwipeAction[] } => {
    const call = callUrl(lead.phone);
    const whatsApp = whatsAppUrl(lead.phone);
    const left: SwipeAction[] = [
      ...(call ? [{ key: "call", label: "Call", icon: "phone" as const, className: "bg-primary", textClassName: "text-primary-foreground", iconColor: colors.primaryForeground, onPress: () => { void Linking.openURL(call); } }] : []),
      ...(whatsApp ? [{ key: "whatsapp", label: "WhatsApp", icon: "message" as const, className: "bg-tile-green-fg", textClassName: "text-background", iconColor: colors.background, onPress: () => { void Linking.openURL(whatsApp); } }] : []),
    ];
    const right: SwipeAction[] = lead.archived ? [] : [
      ...(role === "OWNER" || role === "ADMIN" || role === "MANAGER"
        ? [{ key: "assign", label: "Assign", icon: "personBadge" as const, className: "bg-tile-blue-fg", textClassName: "text-background", iconColor: colors.background, onPress: () => router.push({ pathname: "/lead-assign", params: { leadId: lead.id } }) }]
        : []),
      ...(role === "OWNER" || role === "ADMIN"
        ? [{ key: "archive", label: "Archive", icon: "trash" as const, className: "bg-destructive", textClassName: "text-background", iconColor: colors.background, onPress: () => {
          Alert.alert(`Archive ${lead.name}?`, "The lead leaves your lists and keeps its history. An administrator can find it on the web.", [
            { text: "Cancel", style: "cancel" },
            { text: "Archive", style: "destructive", onPress: () => archive.mutate(lead.id) },
          ]);
        } }]
        : []),
    ];
    return { left, right };
  }, [colors, role, archive]);

  const renderItem = useCallback(({ item, index }: { item: MobileLeadSummary; index: number }) => <LeadRow lead={item} onPress={openLead} now={now} order={index} swipe={swipeFor(item)} />, [openLead, now, swipeFor]);

  async function refresh() {
    setRefreshing(true);
    await list.refetch();
    setRefreshing(false);
  }

  const toggleStatus = (status: LeadStatus) => setChoices(current => ({ ...current, status: current.status === status ? "" : status }));
  const toggleMine = () => setChoices(current => ({ ...current, assignedTo: current.assignedTo ? null : firstPage?.membershipId ?? null }));

  return (
    <View style={[styles.screen, { backgroundColor: materials.canvas }]}>
      <BrandHeader
        title="Leads"
        eyebrow={firstPage ? (firstPage.total === 1 ? "1 lead" : `${firstPage.total.toLocaleString("en-GB")} leads`) : " "}
        actions={<IconButton icon="plus" label="New lead" tone="onBrand" onPress={() => router.push("/lead-form")} />}
      >
        <View style={styles.searchRow}>
          <SearchField tone="onBrand" value={searchText} onChangeText={setSearchText} placeholder="Search name, email or phone" label="Search leads" />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityLabel="Filters">
          <FilterChip tone="onBrand" label="Mine" icon="person" selected={Boolean(choices.assignedTo)} disabled={!firstPage && !choices.assignedTo} onPress={toggleMine} />
          <FilterChip tone="onBrand" label="Today" icon="calendar" selected={choices.createdToday} onPress={() => setChoices(current => ({ ...current, createdToday: !current.createdToday }))} />
          <FilterChip tone="onBrand" label="Overdue" icon="clock" selected={choices.overdue} onPress={() => setChoices(current => ({ ...current, overdue: !current.overdue }))} />
          <View style={styles.divider} />
          {(firstPage?.stages ?? []).map(stage => (
            <FilterChip tone="onBrand" key={stage.status} label={stage.name} dot={leadStatusDots[stage.status]} selected={choices.status === stage.status} onPress={() => toggleStatus(stage.status)} />
          ))}
        </ScrollView>
      </BrandHeader>

      <OfflineBannerRow />

      {list.isPending ? (
        <View>{Array.from({ length: 8 }, (_, index) => <LeadRowSkeleton key={index} />)}</View>
      ) : list.isError && !leads.length ? (
        <ErrorState
          message={list.error instanceof ApiError ? list.error.message : "The leads did not load."}
          onRetry={() => list.refetch()}
          retrying={list.isRefetching}
        />
      ) : (
        <FlashList
          data={leads}
          keyExtractor={lead => lead.id}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
          contentContainerStyle={{ paddingTop: spacing[3], paddingBottom: 112 }}
          ListHeaderComponent={list.isPlaceholderData ? <View style={styles.updating}><ActivityIndicator color={colors.primary} /></View> : null}
          ListEmptyComponent={
            filtered ? (
              <EmptyState
                icon="search"
                title="No matching leads"
                message="Try another name or number, or clear the filters."
                action={<Button title="Clear filters" variant="secondary" block={false} onPress={() => { setSearchText(""); setChoices(NO_LEAD_FILTERS); }} />}
              />
            ) : (
              <EmptyState icon="leads" title="No leads yet" message="New enquiries from your website, ads and team appear here." />
            )
          }
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <View style={styles.footer}><ActivityIndicator color={colors.primary} /></View>
            ) : list.isFetchNextPageError ? (
              <View style={styles.footer}>
                <Button title="Load more" variant="secondary" block={false} onPress={() => list.fetchNextPage()} />
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

function filtersFromLink(filter: string | undefined): Omit<LeadListFilters, "search"> {
  if (filter === "today") return { ...NO_LEAD_FILTERS, createdToday: true };
  if (filter === "overdue") return { ...NO_LEAD_FILTERS, overdue: true };
  return NO_LEAD_FILTERS;
}

function OfflineBannerRow() {
  return <View style={styles.banner}><OfflineBanner /></View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  searchRow: { paddingHorizontal: spacing[4] },
  chips: { gap: spacing[2], paddingHorizontal: spacing[4], alignItems: "center" },
  divider: { width: StyleSheet.hairlineWidth, height: 22, marginHorizontal: spacing[1], backgroundColor: "rgba(255,255,255,0.35)" },
  footer: { paddingVertical: spacing[5], alignItems: "center" },
  updating: { paddingVertical: spacing[2], alignItems: "center" },
  banner: { paddingHorizontal: spacing[4] },
});
