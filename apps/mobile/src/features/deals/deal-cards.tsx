import type { MobileDeal } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { useLeadDeals } from "@/api/deals";
import { TintedButton } from "@/components/ui/buttons";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { space } from "@/theme/tokens";

import { DealRow } from "./deal-row";

/** The deals with this customer, and "Create Deal". Nothing while they load. */
export function LeadDealsCard({ query, leadId }: { query: Pick<ReturnType<typeof useLeadDeals>, "data" | "isError" | "refetch">; leadId: string }) {
  const { data } = query;
  if (!data) {
    return query.isError ? (
      <RichCard title="Deals" symbol="flag">
        <ListRow title="Try Again" subtitle="The deals did not load." subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void query.refetch(); }} />
      </RichCard>
    ) : null;
  }
  const won = data.leadStatus === "WON" || data.leadStatus === "CONVERTED";
  return (
    <RichCard title="Deals" symbol="flag">
      <View style={styles.rows}>{data.deals.map(deal => <DealRow key={deal.id} deal={deal} on="lead" />)}</View>
      {data.deals.length ? null : (
        <Text variant="subhead" color="secondaryLabel">
          {data.blocked ?? (won ? "This lead is Won but has no deal. Create one to record the property and price." : "Create a deal when the client makes an offer.")}
        </Text>
      )}
      {data.blocked ? null : <TintedButton title="Create Deal" size="inline" onPress={() => router.push({ pathname: "/deal-form", params: { leadId } })} />}
    </RichCard>
  );
}

/** The deals on a property; nothing when there are none the member may open. */
export function PropertyDealsCard({ deals }: { deals: MobileDeal[] | undefined }) {
  return deals?.length ? <RichCard title="Deals" symbol="flag"><View style={styles.rows}>{deals.map(deal => <DealRow key={deal.id} deal={deal} on="property" />)}</View></RichCard> : null;
}

/** The rows bring their own side padding; the card has it already. */
const styles = StyleSheet.create({ rows: { marginHorizontal: -space.rowHorizontal } });
