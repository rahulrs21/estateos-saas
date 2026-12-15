import type { MobileDashboard } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { BarSparkline, StatWidget } from "@/components/ui/stat-widget";

import { newLeadsWidget, outcomeCaptions } from "./today-model";

const EMPTY_DAYS = Array.from({ length: 30 }, () => 0);
const DASH = "–";

/**
 * New Leads with its 30-day chart, then Won and Negotiating side by side. While the figures load,
 * or when they fail, the widgets keep their shape with a dash instead of a number.
 */
export function TodayWidgets({ dashboard }: { dashboard: MobileDashboard | undefined }) {
  const leads = dashboard?.leads.status === "ok" ? dashboard.leads.data : null;
  const negotiation = dashboard?.pipeline.status === "ok" ? dashboard.pipeline.data.negotiation : null;
  const widget = leads ? newLeadsWidget(leads) : null;
  const captions = leads && negotiation !== null ? outcomeCaptions(leads, negotiation) : null;
  const openLeads = () => router.navigate("/leads");

  return (
    <>
      <StatWidget
        size="large"
        symbol="person"
        label="New Leads"
        labelColor="tint"
        aside={dashboard?.label ?? "Last 30 days"}
        value={widget?.total ?? DASH}
        caption={widget?.perDay}
        onPress={openLeads}
      >
        <BarSparkline values={widget?.daily ?? EMPTY_DAYS} labels={widget?.labels} />
      </StatWidget>
      <View style={styles.pair}>
        <StatWidget symbol="checkCircle" label="Won" labelColor="successText" value={leads?.won ?? DASH} caption={captions?.won} onPress={openLeads} />
        <StatWidget symbol="trendUp" label="Negotiating" labelColor="warningText" value={negotiation ?? DASH} caption={captions?.negotiating} onPress={openLeads} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", gap: 12 },
});
