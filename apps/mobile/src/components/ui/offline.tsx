import { StyleSheet, View } from "react-native";

import { OFFLINE_MESSAGE } from "@/api/client";

import { TintedButton } from "./buttons";
import { Glyph } from "./glyph";
import { EmptyState } from "./states";
import { Text } from "./text";
import { useColors } from "@/theme";

/** The parts of a query these need. Without internet a request waits ("paused") instead of failing. */
interface WaitingQuery {
  data?: unknown;
  fetchStatus?: string;
  isPlaceholderData?: boolean;
}

/**
 * Whether what was asked for cannot be shown until the internet is back: nothing has loaded, or
 * what is on screen still answers the last search or filter, and must not pass for this one.
 */
export function waitsForInternet(query: WaitingQuery): boolean {
  return query.fetchStatus === "paused" && (!query.data || Boolean(query.isPlaceholderData));
}

/** Instead of a list that is waiting for the internet. The request goes out by itself once it is back. */
export function NoInternet({ onRetry }: { onRetry: () => void }) {
  return <EmptyState icon="offline" title="No Internet" message={OFFLINE_MESSAGE} action={<TintedButton title="Try Again" size="inline" onPress={onRetry} />} />;
}

/** Above results that are the right ones but could not be refreshed. */
export function OfflineNote({ query }: { query: WaitingQuery }) {
  const colors = useColors();
  if (query.fetchStatus !== "paused" || waitsForInternet(query)) return null;
  return (
    <View style={styles.note} accessible accessibilityLiveRegion="polite">
      <Glyph name="offline" size={16} color={colors.secondaryLabel} />
      <Text variant="footnote" color="secondaryLabel" style={styles.text}>No internet. This is what loaded last.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 4, marginBottom: 8 },
  text: { flexShrink: 1 },
});
