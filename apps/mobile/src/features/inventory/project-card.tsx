import type { Picked } from "@estateos/shared/mobile";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useProjectBuildings } from "@/api/inventory-forms";
import { useProjects } from "@/api/projects";
import { Glyph } from "@/components/ui/glyph";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { ChipButton, ChoiceBox, FieldBox, FormCard, SelectRow } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";

/** Few enough to stay a short list; searching finds the rest. */
const RESULTS = 6;

type Actions = { label: string; selected?: boolean; onPress: () => void }[];

/** The project and building a property belongs to, both optional: a property can stand on its own. */
export function ProjectCard({ companyId, project, building, disabled, onChange, show }: {
  companyId: string; project: Picked | null; building: Picked | null; disabled: boolean;
  onChange: (project: Picked | null, building: Picked | null) => void;
  show: (request: { title: string; actions: Actions }) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const buildings = useProjectBuildings(companyId, project?.id ?? null);
  const list = buildings.data ?? [];

  return (
    <FormCard symbol="building" title="Project" footer={project ? undefined : "Leave this empty for a property that is not part of a project."}>
      {project ? (
        <View style={styles.row}>
          <Text variant="subhead" weight="600" style={styles.grow}>{project.name}</Text>
          {disabled ? null : <ChipButton label="Remove" accessibilityLabel={`Remove ${project.name}`} onPress={() => onChange(null, null)} />}
        </View>
      ) : null}
      {project && (list.length || building) ? (
        <ChoiceBox
          label="Building"
          value={building?.name ?? "None"}
          onPress={() => {
            if (disabled) return;
            show({ title: "Building", actions: [
              { label: "None", selected: !building, onPress: () => onChange(project, null) },
              ...list.map(item => ({ label: item.name, selected: item.id === building?.id, onPress: () => onChange(project, item) })),
            ] });
          }}
        />
      ) : null}
      {project && buildings.isError ? (
        <View style={styles.row}>
          <Text variant="footnote" color="secondaryLabel" style={styles.grow}>The buildings of this project did not load.</Text>
          <ChipButton label="Try Again" accessibilityLabel="Try loading the buildings again" onPress={() => { void buildings.refetch(); }} />
        </View>
      ) : null}
      {choosing ? (
        <ProjectSearch companyId={companyId} chosen={project?.id ?? null} onPick={next => { setChoosing(false); if (next.id !== project?.id) onChange(next, null); }} />
      ) : disabled ? null : (
        <View style={styles.start}><ChipButton label={project ? "Change Project" : "Choose Project"} accessibilityLabel={project ? "Change project" : "Choose project"} onPress={() => setChoosing(true)} /></View>
      )}
      {choosing ? <View style={styles.start}><ChipButton label="Close Search" accessibilityLabel="Close the project search" onPress={() => setChoosing(false)} /></View> : null}
    </FormCard>
  );
}

function ProjectSearch({ companyId, chosen, onPick }: { companyId: string; chosen: string | null; onPick: (project: Picked) => void }) {
  const colors = useColors();
  const [text, setText] = useState("");
  const search = useDebounced(text.trim());
  const projects = useProjects(companyId, search);
  const rows = (projects.data?.pages[0]?.projects ?? []).slice(0, RESULTS);
  return (
    <>
      <FieldBox
        label="Search projects" placeholder="Project or developer" value={text} onChangeText={setText} autoCorrect={false} maxLength={120} returnKeyType="search"
        leading={<Glyph name="search" size={16} color={colors.secondaryLabel} />}
      />
      {waitsForInternet(projects) ? <NoInternet onRetry={() => { void projects.refetch(); }} /> : projects.isPending || projects.isPlaceholderData ? (
        <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading projects" />
      ) : projects.isError ? (
        <View style={styles.row}>
          <Text variant="footnote" color="secondaryLabel" style={styles.grow}>{projects.error instanceof ApiError ? projects.error.message : "The projects did not load."}</Text>
          <ChipButton label="Try Again" accessibilityLabel="Try loading the projects again" onPress={() => { void projects.refetch(); }} />
        </View>
      ) : rows.length ? rows.map(row => (
        <SelectRow key={row.id} title={row.name} subtitle={row.developer?.name} selected={row.id === chosen} onPress={() => onPick({ id: row.id, name: row.name })} />
      )) : <Text variant="footnote" color="secondaryLabel">{search ? "No project matches this search." : "No projects yet. They are added on the EstateOS website."}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  start: { alignItems: "flex-start" },
});
