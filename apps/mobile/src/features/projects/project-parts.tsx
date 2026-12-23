import { constructionLabels, type MobileDeveloperSummary, type MobileProjectSummary, type MobileProjectUnit } from "@estateos/shared/mobile";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius, type ColorToken } from "@/theme/tokens";

const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** "Handover Dec 2027", or "Handed over Jun 2026"; null without a date. */
export function handoverLabel(project: Pick<MobileProjectSummary, "handoverDate" | "handedOver">): string | null {
  if (!project.handoverDate) return null;
  const date = new Date(project.handoverDate);
  if (Number.isNaN(date.getTime())) return null;
  return `${project.handedOver ? "Handed over" : "Handover"} ${MONTH_YEAR.format(date)}`;
}

/** The construction stage in words and a tone: completed green, on hold orange, the rest the tint. */
export function constructionOf(project: Pick<MobileProjectSummary, "constructionStatus" | "projectStatus">): { label: string; color: ColorToken } {
  if (project.constructionStatus === "COMPLETED") return { label: constructionLabels.COMPLETED, color: "successText" };
  if (project.constructionStatus === "ON_HOLD") return { label: constructionLabels.ON_HOLD, color: "warningText" };
  if (project.constructionStatus) return { label: constructionLabels[project.constructionStatus], color: "tint" };
  return { label: project.projectStatus === "COMPLETED" ? "Completed" : "Active", color: "secondaryLabel" };
}

const TYPE_NAMES: Record<MobileProjectUnit["propertyType"], string> = {
  APARTMENT: "apartment", VILLA: "villa", TOWNHOUSE: "townhouse", PENTHOUSE: "penthouse", PLOT: "plot",
  COMMERCIAL: "commercial unit", OFFICE: "office", RETAIL: "retail unit", WAREHOUSE: "warehouse",
};

/** "Unit C1-33", then "3-bed townhouse · Cluster C". */
export function unitLines(unit: MobileProjectUnit): { title: string; subtitle: string } {
  const kind = unit.bedrooms == null ? TYPE_NAMES[unit.propertyType] : unit.bedrooms === 0 ? `studio ${TYPE_NAMES[unit.propertyType]}` : `${unit.bedrooms}-bed ${TYPE_NAMES[unit.propertyType]}`;
  return {
    title: unit.unitNumber ? `Unit ${unit.unitNumber}` : unit.reference,
    subtitle: [kind.charAt(0).toUpperCase() + kind.slice(1), unit.building].filter(Boolean).join(" · "),
  };
}

/** A project as a soft card: an icon, the name, developer · place, then construction, price and availability. */
export const ProjectCard = memo(function ProjectCard({ project, onPress }: { project: MobileProjectSummary; onPress: (projectId: string) => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const stage = constructionOf(project);
  const handover = handoverLabel(project);
  const subtitle = [project.developer?.name, project.place].filter(Boolean).join(" · ");
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[project.name, subtitle, stage.label, project.startingPrice, `${project.availableUnits} available`, handover].filter(Boolean).join(", ")}
      onPress={() => onPress(project.id)}
      style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name="building" size={22} color={colors.tint} /></View>
        <View style={styles.text}>
          <Text variant="headline" numberOfLines={1}>{project.name}</Text>
          {subtitle ? <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        <View style={[styles.arrow, { backgroundColor: colors.circleFill }]}><Glyph name="arrowRight" size={14} color={colors.tint} weight="semibold" /></View>
      </View>
      <View style={styles.chips}>
        <View style={[styles.chip, { backgroundColor: colors.inset }]}><Text variant="footnote" weight="600" color={stage.color}>{stage.label}</Text></View>
        {project.startingPrice ? <View style={[styles.chip, { backgroundColor: colors.inset }]}><Text variant="footnote" weight="600">{project.startingPrice}</Text></View> : null}
        <View style={[styles.chip, { backgroundColor: colors.inset }]}><Text variant="footnote" weight="600" color="successText">{`${project.availableUnits} available`}</Text></View>
      </View>
      {handover ? <Text variant="footnote" color="secondaryLabel">{handover}</Text> : null}
    </PressScale>
  );
});

/** A developer as a soft card: a monogram, the name, country · projects, and an arrow. */
export const DeveloperCard = memo(function DeveloperCard({ developer, onPress }: { developer: MobileDeveloperSummary; onPress: (developerId: string) => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const subtitle = [developer.country, `${developer.projectCount} ${developer.projectCount === 1 ? "project" : "projects"}`, developer.active ? null : "Inactive"].filter(Boolean).join(" · ");
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[developer.name, subtitle].join(", ")}
      onPress={() => onPress(developer.id)}
      style={[styles.card, styles.row, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <Monogram initials={leadRowInitials(developer.name)} size={46} tone="soft" />
      <View style={styles.text}>
        <Text variant="headline" numberOfLines={1}>{developer.name}</Text>
        <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{subtitle}</Text>
      </View>
      <View style={[styles.arrow, { backgroundColor: colors.circleFill }]}><Glyph name="arrowRight" size={14} color={colors.tint} weight="semibold" /></View>
    </PressScale>
  );
});

const styles = StyleSheet.create({
  card: { padding: 14, gap: 10, borderRadius: radius.richCard, borderCurve: "continuous" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 1 },
  arrow: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
});
