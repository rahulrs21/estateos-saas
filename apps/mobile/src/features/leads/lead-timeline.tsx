import { formatLeadDate } from "@estateos/shared/leads";
import type { MobileLeadDetail } from "@estateos/shared/mobile";
import { radius, spacing } from "@estateos/shared/tokens";
import { StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/design/icon";
import { Text } from "@/design/text";
import { useTheme, type Theme } from "@/design/theme";

type Entry = MobileLeadDetail["timeline"][number];

/** The same marker families as the web timeline: notes, follow-ups, captures, calls and stage moves. */
function marker(kind: string, { tiles, colors }: Theme): { icon: IconName; bg: string; fg: string } {
  if (kind === "LEAD_NOTE_ADDED") return { icon: "note", ...tiles.blue };
  if (kind.startsWith("FOLLOW_UP")) return { icon: "calendar", ...tiles.amber };
  if (kind === "WEBSITE_LEAD_CAPTURED" || kind === "AD_LEAD_CAPTURED") return { icon: "globe", ...tiles.green };
  if (kind.startsWith("CALL")) return { icon: "phone", ...tiles.violet };
  if (kind === "LEAD_STATUS_CHANGED") return { icon: "flag", ...tiles.teal };
  return { icon: "clock", bg: colors.muted, fg: colors.mutedForeground };
}

export function LeadTimeline({ entries }: { entries: Entry[] }) {
  const theme = useTheme();
  return (
    <View>
      {entries.map((entry, index) => {
        const { icon, bg, fg } = marker(entry.kind, theme);
        const last = index === entries.length - 1;
        return (
          <View
            key={entry.id}
            style={styles.entry}
            accessible
            accessibilityLabel={[entry.title, entry.actor, formatLeadDate(entry.createdAt, true), entry.description, entry.note].filter(Boolean).join(". ")}
          >
            <View style={styles.rail}>
              <View style={[styles.marker, { backgroundColor: bg }]}><Icon name={icon} size={13} color={fg} /></View>
              {last ? null : <View style={[styles.line, { backgroundColor: theme.colors.border }]} />}
            </View>
            <View style={[styles.body, last ? null : styles.spaced]}>
              <View style={styles.heading}>
                <Text variant="footnote" weight="600" style={styles.title}>{entry.title}</Text>
                <Text variant="caption" tone="muted">{formatLeadDate(entry.createdAt, true)}</Text>
              </View>
              <Text variant="caption" tone="muted">{entry.actor}</Text>
              {entry.description ? <Text variant="footnote" tone="muted">{entry.description}</Text> : null}
              {entry.note ? (
                <View style={[styles.note, { backgroundColor: theme.colors.muted }]}>
                  <Text variant="footnote" selectable>{entry.note}</Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: "row", gap: spacing[3] },
  rail: { alignItems: "center", width: 28 },
  marker: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  line: { flex: 1, width: StyleSheet.hairlineWidth * 2, marginVertical: 2 },
  body: { flex: 1, gap: 2, paddingTop: 4, minWidth: 0 },
  spaced: { paddingBottom: spacing[5] },
  heading: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing[2] },
  title: { flexShrink: 1 },
  note: { marginTop: spacing[2], borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: spacing[2] + 2 },
});
