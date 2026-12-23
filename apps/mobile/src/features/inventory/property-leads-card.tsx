import { leadStatusLabels } from "@estateos/shared/leads";
import type { PropertyLeads } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { ListRow } from "@/components/ui/list-row";
import { StageLabel } from "@/components/ui/stage-label";
import { Text } from "@/components/ui/text";
import { countOf } from "@/lib/count";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

import { matchReasons } from "./property-model";
import { InfoCard } from "./property-parts";

const SHOWN = 3;

/** Leads whose recorded requirements fit this property, best fit first; each opens the lead. */
export function PropertyLeadsCard({ query }: { query: { data?: PropertyLeads; isError: boolean; error: unknown; refetch: () => unknown } }) {
  const colors = useColors();
  const [all, setAll] = useState(false);
  const { data, error } = query;
  // The server decides who may match leads to inventory; the card is simply not there for others.
  if (!data && error instanceof ApiError && error.status === 403) return null;
  const rows = data ? data.matches.slice(0, all ? undefined : SHOWN) : [];
  return (
    <InfoCard symbol="people" title="Matching Leads">
      {data ? (
        rows.length ? (
          <View style={styles.rows}>
            {rows.map(lead => (
              <ListRow
                key={lead.leadId}
                title={lead.name}
                titleWeight="600"
                subtitle={matchReasons(lead.reasons)}
                subtitleVariant="footnote"
                subtitleLines={2}
                trailing={<StageLabel status={lead.status} name={leadStatusLabels[lead.status]} />}
                onPress={() => router.push({ pathname: "/lead/[leadId]", params: { leadId: lead.leadId } })}
              />
            ))}
            {!all && data.matches.length > SHOWN ? (
              <ListRow title={`Show All ${data.matches.length}`} titleColor="tint" accessory="none" onPress={() => setAll(true)} />
            ) : null}
            {all && data.totalMatches > data.matches.length ? (
              <Text variant="footnote" color="secondaryLabel" style={styles.note}>{`The best ${data.matches.length} of ${countOf(data.totalMatches, "lead")}.`}</Text>
            ) : null}
          </View>
        ) : (
          <Text variant="subhead" color="secondaryLabel">{data.note ?? "No open lead's requirements fit this property yet."}</Text>
        )
      ) : query.isError ? (
        <View style={styles.rows}>
          <ListRow title="Try Again" subtitle="The matching leads did not load." subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void query.refetch(); }} />
        </View>
      ) : <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading matching leads" />}
    </InfoCard>
  );
}

const styles = StyleSheet.create({
  /** The rows bring their own side padding; the card has it already. */
  rows: { marginHorizontal: -space.rowHorizontal },
  note: { paddingHorizontal: space.rowHorizontal },
});
