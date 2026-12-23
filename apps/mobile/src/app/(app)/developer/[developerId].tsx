import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useDeveloper } from "@/api/projects";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { ContactLine, LeadActions, LeadHero, RichCard } from "@/features/leads/lead-detail-rich";
import { ProjectCard } from "@/features/projects/project-parts";
import { callUrl, emailUrl } from "@/lib/contact";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const open = (url: string | null) => (url ? () => { void Linking.openURL(url); } : null);

/** A website as a link the phone can open: https only, a bare domain gains it. */
export function websiteUrl(website: string | null): string | null {
  const value = website?.trim();
  if (!value) return null;
  const url = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * One developer, as on the web's developer page: call, email and website in one tap, about, the
 * head office and their projects (each opens the project). Read-only.
 */
export default function DeveloperScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { developerId = "" } = useLocalSearchParams<{ developerId?: string }>();
  const { company } = useActiveCompany();
  const detail = useDeveloper(company.id, developerId);
  const [refreshing, setRefreshing] = useState(false);
  const data = detail.data;

  if (!data) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <HeroHeader title="Developer" onBack={() => router.back()} />
        <View style={detail.isError ? styles.state : styles.loadingArea}>
          {detail.isError ? (
            <GroupedSection footer={detail.error instanceof ApiError ? detail.error.message : "This developer did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void detail.refetch(); }} />
            </GroupedSection>
          ) : <DetailSkeleton label="Loading the developer" />}
        </View>
      </View>
    );
  }

  const { developer, projects, projectsTotal } = data;
  const call = open(callUrl(developer.phone));
  const email = open(emailUrl(developer.email));
  const site = open(websiteUrl(developer.website));
  const refresh = async () => {
    setRefreshing(true);
    try { await detail.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#FFFFFF" progressBackgroundColor={colors.surface} />}
      >
        <LeadHero name={developer.name} stage={developer.country ?? "Developer"} urgent={false} score={null} onEdit={null} />
        <View style={[styles.sheet, styles.sheetPadding, groundStyle(colors), { paddingBottom: 32 + insets.bottom }]}>
          <LeadActions actions={[
            { symbol: "phone", label: "call", accessibilityLabel: `Call ${developer.name}`, onPress: call },
            { symbol: "envelope", label: "mail", accessibilityLabel: `Email ${developer.name}`, onPress: email },
            { symbol: "share", label: "website", accessibilityLabel: `Open ${developer.name}'s website`, onPress: site },
          ]} />

          {developer.description || developer.headOffice || developer.phone || developer.email ? (
            <RichCard title="About" symbol="building">
              {developer.description ? <Text variant="body">{developer.description}</Text> : null}
              {developer.phone ? <ContactLine symbol="phone" label="phone" value={developer.phone} onPress={call} hint="Calls this number" /> : null}
              {developer.email ? <ContactLine symbol="envelope" label="email" value={developer.email} onPress={email} hint="Writes an email" /> : null}
              {developer.headOffice ? <ContactLine symbol="map" label="head office" value={developer.headOffice} onPress={null} /> : null}
            </RichCard>
          ) : null}

          <RichCard title="Projects" symbol="houseBig" accessory={<Text variant="footnote" color="secondaryLabel">{String(projectsTotal)}</Text>}>
            {projects.length ? (
              <View style={styles.projects}>
                {projects.map(project => (
                  <ProjectCard key={project.id} project={project} onPress={projectId => router.push({ pathname: "/project/[projectId]", params: { projectId } })} />
                ))}
              </View>
            ) : <Text variant="subhead" color="secondaryLabel">No projects yet</Text>}
          </RichCard>

          <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>Developers are edited on the EstateOS web app.</Text>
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
  projects: { gap: 10 },
  loadingArea: { flex: 1, paddingHorizontal: space.screen, paddingTop: 20 },
  state: { flex: 1, justifyContent: "center", paddingHorizontal: space.screen },
  footnote: { textAlign: "center", marginTop: 4 },
});
