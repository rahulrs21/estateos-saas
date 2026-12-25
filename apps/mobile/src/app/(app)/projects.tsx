import { FlashList } from "@shopify/flash-list";
import type { MobileDeveloperSummary, MobileProjectSummary } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useDevelopers, useProjects } from "@/api/projects";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { Text } from "@/components/ui/text";
import { ListSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { DeveloperCard, ProjectCard } from "@/features/projects/project-parts";
import { countOf } from "@/lib/count";
import { useDebounced } from "@/lib/use-debounced";
import { INVENTORY_CLOSED, isForbidden } from "@/features/inventory/inventory-model";
import { uniqueById } from "@/lib/unique";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

type Row = { kind: "project"; item: MobileProjectSummary } | { kind: "developer"; item: MobileDeveloperSummary };

/**
 * Projects and developers, as on the web's inventory pages: search, then a project or developer to
 * open. Read-only (they are added and edited on the web). Members who may not see inventory (managers,
 * as on the web) get the server's reason.
 */
export default function ProjectsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const [view, setView] = useState<"projects" | "developers">("projects");
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);
  const projects = useProjects(company.id, view === "projects" ? search : "");
  const developers = useDevelopers(company.id, view === "developers" ? search : "");
  const list = view === "projects" ? projects : developers;
  // Without internet a new search or filter waits; the last results must not pass for its answer.
  const waiting = waitsForInternet(list);

  const rows = useMemo<Row[]>(() => (view === "projects"
    ? uniqueById(projects.data?.pages.flatMap(page => page.projects) ?? []).map(item => ({ kind: "project" as const, item }))
    : uniqueById(developers.data?.pages.flatMap(page => page.developers) ?? []).map(item => ({ kind: "developer" as const, item }))), [view, projects.data, developers.data]);
  const projectTotal = waitsForInternet(projects) ? undefined : projects.data?.pages[0]?.total;
  const developerTotal = waitsForInternet(developers) ? undefined : developers.data?.pages[0]?.total;

  const openProject = useCallback((projectId: string) => router.push({ pathname: "/project/[projectId]", params: { projectId } }), []);
  const openDeveloper = useCallback((developerId: string) => router.push({ pathname: "/developer/[developerId]", params: { developerId } }), []);
  const renderItem = useCallback(({ item }: { item: Row }) => (
    <View style={styles.cardGap}>
      {item.kind === "project" ? <ProjectCard project={item.item} onPress={openProject} /> : <DeveloperCard developer={item.item} onPress={openDeveloper} />}
    </View>
  ), [openProject, openDeveloper]);
  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Projects"
        subtitle={projectTotal != null && developerTotal != null ? `${countOf(projectTotal, "project")} · ${countOf(developerTotal, "developer")}` : " "}
        onBack={() => router.back()}
      >
        <HeroSearch
          value={searchText}
          onChangeText={setSearchText}
          placeholder={view === "projects" ? "Search project, code or area" : "Search developer"}
          accessibilityLabel={view === "projects" ? "Search projects" : "Search developers"}
        />
      </HeroHeader>
      <View style={[styles.sheet, groundStyle(colors)]}>
        <FlashList
          data={waiting || list.isPending || (list.isError && !rows.length) ? [] : rows}
          keyExtractor={row => `${row.kind}:${row.item.id}`}
          getItemType={row => row.kind}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
          onEndReachedThreshold={0.6}
          onEndReached={() => { if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage(); }}
          refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={(
            <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillScroll} contentContainerStyle={styles.pills} accessibilityRole="tablist" accessibilityLabel="Show">
              <FilterPill label="Projects" count={projectTotal} selected={view === "projects"} onPress={() => setView("projects")} />
              <FilterPill label="Developers" count={developerTotal} selected={view === "developers"} onPress={() => setView("developers")} />
            </ScrollView>
            <OfflineNote query={list} />
            </>
          )}
          ListEmptyComponent={waiting ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label={`Loading ${view}`} />
          ) : isForbidden(list.error) ? (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">Not Available</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>{INVENTORY_CLOSED}</Text>
            </View>
          ) : list.isError ? (
            <View style={styles.errorGroup}>
              <GroupedSection footer={list.error instanceof ApiError ? list.error.message : `The ${view} did not load.`}>
                <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
              </GroupedSection>
            </View>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{search ? "No Results" : view === "projects" ? "No Projects" : "No Developers"}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>
                {search ? "Try another name, code or area." : "Projects and developers are added on the EstateOS web app."}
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
  pillScroll: { marginHorizontal: -space.screen, marginBottom: 14 },
  pills: { gap: 8, paddingHorizontal: space.screen },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  errorGroup: { paddingTop: 4 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
