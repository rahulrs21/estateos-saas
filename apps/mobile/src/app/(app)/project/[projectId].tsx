import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useProject } from "@/api/projects";
import { TintedButton } from "@/components/ui/buttons";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { Text } from "@/components/ui/text";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { writeAbout } from "@/features/ai-content/open";
import { useActiveCompany } from "@/features/company/active-company";
import { askAbout } from "@/features/copilot/ask-subject";
import { statusOf } from "@/features/inventory/inventory-model";
import { ContactLine, LeadHero, RichCard, Tile, Tiles } from "@/features/leads/lead-detail-rich";
import { constructionOf, handoverLabel, unitLines } from "@/features/projects/project-parts";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** A maps search for the place: the coordinates the server allowed, else the address or place name. */
export function mapsUrl(project: { name: string; address: string | null; place: string | null; location: { latitude: number; longitude: number } | null }) {
  if (project.location) return `https://www.google.com/maps/search/?api=1&query=${project.location.latitude},${project.location.longitude}`;
  const query = project.address ?? project.place;
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${project.name}, ${query}`)}` : null;
}

/**
 * One project, as on the web's project page, for an agent on site: the facts (starting price, units,
 * availability, handover), the description, where it is, its developer and its units (each opens the
 * property). Read-only.
 */
export default function ProjectScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { projectId = "" } = useLocalSearchParams<{ projectId?: string }>();
  const { company } = useActiveCompany();
  const detail = useProject(company.id, projectId);
  const [refreshing, setRefreshing] = useState(false);
  const data = detail.data;

  if (!data) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <HeroHeader title="Project" onBack={() => router.back()} />
        <View style={detail.isError ? styles.state : styles.loadingArea}>
          {detail.isError ? (
            <LoadProblem record="project" error={detail.error} onRetry={() => { void detail.refetch(); }} />
          ) : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading the project" />}
        </View>
      </View>
    );
  }

  const { project, units, unitsTotal } = data;
  const stage = constructionOf(project);
  const handover = handoverLabel(project);
  const maps = mapsUrl(project);
  const refresh = async () => {
    setRefreshing(true);
    try { await detail.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={refreshing && detail.fetchStatus !== "paused"} onRefresh={refresh} tintColor="#FFFFFF" progressBackgroundColor={colors.surface} />}
      >
        <LeadHero name={project.name} stage={stage.label} urgent={false} score={null} onEdit={null} onAsk={() => askAbout("project", project.name)} />
        <View style={[styles.sheet, styles.sheetPadding, groundStyle(colors), { paddingBottom: 32 + insets.bottom }]}>
          <OfflineNote query={detail} />
          <Tiles>
            <Tile label="from" value={project.startingPrice?.replace(/^From /, "") ?? "On request"} />
            <Tile label="available" value={`${project.availableUnits}${project.totalUnits != null ? ` of ${project.totalUnits}` : ""}`} />
          </Tiles>
          {handover || project.code ? (
            <Tiles>
              {handover ? <Tile label={project.handedOver ? "handed over" : "handover"} value={handover.replace(/^Handed over |^Handover /, "")} /> : null}
              {project.code ? <Tile label="code" value={project.code} /> : null}
            </Tiles>
          ) : null}

          {project.description ? (
            <RichCard title="About" symbol="doc">
              <Text variant="body">{project.description}</Text>
            </RichCard>
          ) : null}

          <TintedButton title="Write with AI" size="inline" accessibilityHint="Opens a form for marketing copy about this project" onPress={() => writeAbout("PROJECT_MARKETING", "PROJECT_OVERVIEW", "project", project.id)} />

          <RichCard title="Location" symbol="map">
            <ContactLine
              symbol="map"
              label={project.location?.approximate ? "approximate area" : "place"}
              value={project.address ?? project.place ?? "Not set"}
              onPress={maps ? () => { void Linking.openURL(maps); } : null}
              hint="Opens the place in Maps"
            />
          </RichCard>

          {project.developer ? (
            <RichCard title="Developer" symbol="building">
              <ListRow title={project.developer.name} onPress={() => router.push({ pathname: "/developer/[developerId]", params: { developerId: project.developer!.id } })} />
            </RichCard>
          ) : null}

          <RichCard title="Units" symbol="houseBig" accessory={<Text variant="footnote" color="secondaryLabel">{String(unitsTotal)}</Text>}>
            {units.length ? units.map(unit => {
              const lines = unitLines(unit);
              const status = statusOf(unit);
              return (
                <ListRow
                  key={unit.id}
                  title={lines.title}
                  subtitle={lines.subtitle}
                  subtitleVariant="footnote"
                  trailing={<Text variant="footnote" weight="600" color={status.color}>{status.label}</Text>}
                  onPress={() => router.push({ pathname: "/property/[propertyId]", params: { propertyId: unit.id } })}
                />
              );
            }) : <Text variant="subhead" color="secondaryLabel">No units added yet</Text>}
            {unitsTotal > units.length ? <Text variant="footnote" color="secondaryLabel">{`Showing ${units.length} of ${unitsTotal}. See them all in Inventory.`}</Text> : null}
          </RichCard>

          <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>Projects are edited on the EstateOS web app.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The sheet reaches the end of the page, so its ground (Liquid Glass) never stops short.
  page: { flexGrow: 1 },
  sheet: { flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  sheetPadding: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  loadingArea: { flex: 1, paddingHorizontal: space.screen, paddingTop: 20 },
  state: { flex: 1, justifyContent: "center", paddingHorizontal: space.screen },
  footnote: { textAlign: "center", marginTop: 4 },
});
