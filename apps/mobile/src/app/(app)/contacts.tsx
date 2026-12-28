import { FlashList } from "@shopify/flash-list";
import { canEditContacts, type MobileContact } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useContacts } from "@/api/contacts";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { Text } from "@/components/ui/text";
import { ListSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { ContactRowCard } from "@/features/contacts/contact-parts";
import { countOf } from "@/lib/count";
import { useDebounced } from "@/lib/use-debounced";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/**
 * Contacts, as on the web's Contacts page: the people behind leads, searchable by name, email or
 * phone. Owners and admins see every contact; other members see the contacts of their own leads
 * (the server decides). Owners and administrators add contacts with the plus.
 */
export default function ContactsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const canAdd = canEditContacts(company.role);
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);
  const list = useContacts(company.id, search);
  // Without internet a new search or filter waits; the last results must not pass for its answer.
  const waiting = waitsForInternet(list);
  const total = waiting ? undefined : list.data?.pages[0]?.total;
  const contacts = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.contacts) ?? []).filter(contact => !seen.has(contact.id) && Boolean(seen.add(contact.id)));
  }, [list.data]);

  const open = useCallback((contactId: string) => router.push({ pathname: "/contact/[contactId]", params: { contactId } }), []);
  const renderItem = useCallback(({ item }: { item: MobileContact }) => <View style={styles.cardGap}><ContactRowCard contact={item} onPress={open} /></View>, [open]);
  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Contacts"
        subtitle={total != null ? countOf(total, "contact") : " "}
        onBack={() => router.back()}
        actions={canAdd ? <HeroButton symbol="plus" label="New contact" onPress={() => router.push("/contact-form")} /> : null}
      >
        <HeroSearch value={searchText} onChangeText={setSearchText} placeholder="Search name, phone or email" accessibilityLabel="Search contacts" />
      </HeroHeader>
      <View style={[styles.sheet, groundStyle(colors)]}>
        <FlashList
          data={waiting || list.isPending || (list.isError && !contacts.length) ? [] : contacts}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={<OfflineNote query={list} />}
          ListEmptyComponent={waiting ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label="Loading contacts" />
          ) : list.isError ? (
            <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "Your contacts did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
            </GroupedSection>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{search ? "No Results" : "No Contacts"}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>
                {search ? "Try another name, phone number or email." : canAdd ? "Contacts appear here as leads come in, or when you add one with the plus." : "Contacts appear here as leads are assigned to you."}
              </Text>
            </View>
          )}
          ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View> : null}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 18 },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
