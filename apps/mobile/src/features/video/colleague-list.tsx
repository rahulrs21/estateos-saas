import { canonicalUuid } from "@estateos/shared/leads";
import { MAX_INVITEES } from "@estateos/shared/video";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useMeetingAttendees } from "@/api/meetings";
import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { ChipButton, SelectRow } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { useColors } from "@/theme";
import { colors as palettes } from "@/theme/tokens";

/** Colleagues to invite, more than one at a time. `night`: over a call, which is always dark. */
export function ColleagueList({ companyId, exclude = [], chosen, onChange, disabled = false, night = false }: {
  companyId: string; exclude?: readonly string[]; chosen: readonly string[]; onChange: (ids: string[]) => void; disabled?: boolean; night?: boolean;
}) {
  const scheme = useColors();
  const colors = night ? palettes.dark : scheme;
  const list = useMeetingAttendees(companyId, true);
  const hidden = new Set(exclude.map(canonicalUuid));
  const people = (list.data ?? []).filter(person => !person.isYou && !hidden.has(canonicalUuid(person.id)));
  if (!list.data) {
    return list.isError ? (
      <View style={styles.failed}>
        <Text variant="subhead" style={{ color: colors.secondaryLabel }}>Your colleagues did not load.</Text>
        <ChipButton label="Try Again" accessibilityLabel="Load your colleagues again" onPress={() => { void list.refetch(); }} />
      </View>
    ) : <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading colleagues" />;
  }
  if (!people.length) return <Text variant="subhead" style={{ color: colors.secondaryLabel }}>{hidden.size > 1 ? "Everyone is invited already." : "There is nobody else in your company yet."}</Text>;
  const full = chosen.length >= MAX_INVITEES;
  return (
    <View style={styles.list}>
      {people.map(person => {
        const selected = chosen.includes(person.id);
        const toggle = () => onChange(selected ? chosen.filter(id => id !== person.id) : [...chosen, person.id]);
        const off = disabled || (full && !selected);
        const avatar = <Monogram initials={leadRowInitials(person.name) || null} size={36} tone="soft" />;
        if (!night) return <SelectRow key={person.id} many title={person.name} leading={avatar} selected={selected} disabled={off} onPress={toggle} />;
        return (
          <PressScale key={person.id} scaleTo={0.98} accessibilityRole="checkbox" accessibilityLabel={person.name} accessibilityState={{ checked: selected, disabled: off }} disabled={off} onPress={toggle} style={[styles.row, { backgroundColor: selected ? colors.circleFill : colors.chatIncoming }]}>
            {avatar}
            <Text variant="body" numberOfLines={1} style={[styles.name, { color: colors.label }]}>{person.name}</Text>
            <Glyph name={selected ? "checkCircle" : "circle"} size={22} color={selected ? colors.tint : colors.secondaryLabel} />
          </PressScale>
        );
      })}
      {full ? <Text variant="footnote" style={{ color: colors.secondaryLabel }}>{`Up to ${MAX_INVITEES} colleagues.`}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  failed: { alignItems: "flex-start", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 12, borderRadius: 16, borderCurve: "continuous" },
  name: { flex: 1, minWidth: 0 },
});
