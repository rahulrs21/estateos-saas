import { useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import type { useActionSheet } from "@/components/ui/action-sheet";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { MenuPill } from "@/components/ui/pill";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { useColors } from "@/theme";
import { hairline, radius, size, space } from "@/theme/tokens";

import { countText, type Figure } from "./report-model";

/** Figures two in a row, each read out as one ("Won, 12, 8%"). */
export function Figures({ title, symbol = "chart", figures, note }: { title: string; symbol?: Parameters<typeof RichCard>[0]["symbol"]; figures: Figure[]; note?: string }) {
  const colors = useColors();
  return (
    <RichCard title={title} symbol={symbol}>
      <View style={styles.figures}>
        {figures.map(({ label, value, note: under }, index) => (
          <View
            key={label}
            accessible
            accessibilityLabel={[label, value === "–" ? "none" : value, under].filter(Boolean).join(", ")}
            style={[styles.figure, index > 1 ? { borderTopWidth: hairline, borderTopColor: colors.separator } : null]}
          >
            <Text variant="footnote" color="secondaryLabel">{label}</Text>
            <Text variant="title2" weight="700">{value}</Text>
            {under ? <Text variant="footnote" color="secondaryLabel">{under}</Text> : null}
          </View>
        ))}
      </View>
      {note ? <Text variant="footnote" color="secondaryLabel">{note}</Text> : null}
    </RichCard>
  );
}

export interface Bar { key: string; label: string; count: number; line?: string | null }

/** A ranked list with a bar per row; past `limit` the rest opens on request. */
export function BarCard({ title, symbol, rows, empty, unit = "lead", limit = 6, note }: {
  title: string; symbol: Parameters<typeof RichCard>[0]["symbol"]; rows: Bar[]; empty: string;
  /** What is counted, for screen readers ("12 leads"). */
  unit?: string; limit?: number; note?: string;
}) {
  const colors = useColors();
  const [all, setAll] = useState(false);
  const max = Math.max(1, ...rows.map(row => row.count));
  // One row too many is shown rather than hidden behind a button.
  const shown = all || rows.length <= limit + 1 ? rows : rows.slice(0, limit);
  return (
    <RichCard title={title} symbol={symbol}>
      {rows.length ? (
        <View style={styles.bars}>
          {shown.map(row => (
            <View key={row.key} accessible accessibilityLabel={[row.label, `${countText(row.count)} ${unit}${row.count === 1 ? "" : "s"}`, row.line].filter(Boolean).join(", ")} style={styles.bar}>
              <View style={styles.barHead}>
                <Text variant="body" numberOfLines={2} style={styles.grow}>{row.label}</Text>
                <Text variant="body" weight="600">{countText(row.count)}</Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.chartEmpty }]}>
                <View style={[styles.track, { width: `${row.count ? Math.max(2, (row.count / max) * 100) : 0}%`, backgroundColor: colors.chartPeak }]} />
              </View>
              {row.line ? <Text variant="footnote" color="secondaryLabel">{row.line}</Text> : null}
            </View>
          ))}
        </View>
      ) : <Text variant="subhead" color="secondaryLabel">{empty}</Text>}
      {shown.length < rows.length ? <ShowAll count={rows.length} onPress={() => setAll(true)} /> : null}
      {note ? <Text variant="footnote" color="secondaryLabel">{note}</Text> : null}
    </RichCard>
  );
}

/** Opens the rest of a list in place, so no chevron. */
export function ShowAll({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Show All ${count}`} onPress={onPress} style={({ pressed }) => [styles.showAll, pressed ? styles.pressed : null]}>
      <Text variant="body" color="tint">{`Show All ${count}`}</Text>
    </Pressable>
  );
}

/** One filter as a pill that opens its choices. Without `any` one of them is always chosen (the period). */
export function FilterMenu<T extends string>({ name, any, options, value, onChange, show }: {
  name: string; any?: string; options: readonly { value: T; label: string }[]; value: T | null;
  onChange: (value: T | null) => void; show: ReturnType<typeof useActionSheet>["show"];
}) {
  return (
    <MenuPill
      name={name}
      value={options.find(option => option.value === value)?.label ?? null}
      onPress={() => show({
        title: name,
        actions: [
          ...(any ? [{ label: any, selected: value === null, onPress: () => onChange(null) }] : []),
          ...options.map(option => ({ label: option.label, selected: option.value === value, onPress: () => onChange(option.value) })),
        ],
      })}
    />
  );
}

export function FilterRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filterRow} accessibilityLabel="Filters">
      {children}
    </ScrollView>
  );
}

interface Loaded { data?: unknown; fetchStatus?: string; isPlaceholderData?: boolean; isError: boolean; error: unknown; refetch: () => Promise<unknown> }

/** The scrolling page under the filters: its cards, or that they are loading or did not load. */
export function ReportPage({ query, ready, label, failed, children }: { query: Loaded; ready: boolean; label: string; failed: string; children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try { await query.refetch(); } finally { setRefreshing(false); }
  };
  const retry = (
    <GroupedSection footer={query.error instanceof ApiError ? query.error.message : failed}>
      <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void query.refetch(); }} />
    </GroupedSection>
  );
  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 32 + insets.bottom }]}
      refreshControl={<RefreshControl refreshing={refreshing && query.fetchStatus !== "paused"} onRefresh={refresh} enabled={ready} tintColor={colors.secondaryLabel} />}
    >
      {/* Figures that could not be refreshed stay, and say so. */}
      {query.isError ? retry : null}
      <OfflineNote query={query} />
      {ready ? children : query.isError ? null : waitsForInternet(query) ? <NoInternet onRetry={() => { void query.refetch(); }} /> : <DetailSkeleton label={label} />}
    </ScrollView>
  );
}

export function NotAvailable({ text }: { text: string }) {
  return (
    <View style={styles.state}>
      <Text variant="title3" color="secondaryLabel">Not Available</Text>
      <Text variant="subhead" color="secondaryLabel" style={styles.center}>{text}</Text>
    </View>
  );
}

export const reportScreen = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
});

const styles = StyleSheet.create({
  figures: { flexDirection: "row", flexWrap: "wrap" },
  figure: { width: "50%", paddingVertical: 10, paddingRight: 10, gap: 2 },
  bars: { gap: 16 },
  bar: { gap: 6 },
  barHead: { flexDirection: "row", gap: 12 },
  track: { height: 6, borderRadius: 3 },
  grow: { flex: 1, minWidth: 0 },
  showAll: { minHeight: size.touch, justifyContent: "center" },
  pressed: { opacity: 0.6 },
  filters: { flexGrow: 0, flexShrink: 0 },
  filterRow: { gap: 8, paddingHorizontal: space.screen, paddingTop: 16, paddingBottom: 10 },
  page: { paddingHorizontal: space.screen, paddingTop: 4, gap: 14 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
});
