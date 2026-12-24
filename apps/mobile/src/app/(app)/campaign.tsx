import { isReportPeriod, REPORT_PERIOD_LABELS, REPORT_PERIODS, seesCampaigns, type MobileCampaign, type ReportPeriod } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCampaign } from "@/api/reports";
import { useActionSheet } from "@/components/ui/action-sheet";
import { HeroHeader } from "@/components/ui/hero-header";
import { CardRow } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { campaignFigureTiles, periodText } from "@/features/reports/report-model";
import { BarCard, Figures, FilterMenu, FilterRow, NotAvailable, ReportPage, reportScreen, ShowAll } from "@/features/reports/report-parts";
import { groundStyle, useColors } from "@/theme";

const ENTRIES = 5;

/** One campaign: its figures for the chosen days, what was spent, its details and where its leads came from. */
export default function CampaignScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const allowed = seesCampaigns(company.role);
  const { key = "", name, period: from } = useLocalSearchParams<{ key: string; name?: string; period?: string }>();
  const [period, setPeriod] = useState<ReportPeriod>(isReportPeriod(from) ? from : "30d");
  const { show, sheet } = useActionSheet();
  const detail = useCampaign(company.id, key, period, allowed);
  const { data } = detail;

  return (
    <View style={[reportScreen.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title={data?.campaign.name ?? name ?? "Campaign"}
        titleLines={2}
        subtitle={data ? [data.campaign.status ?? "Found in leads", data.campaign.platform, periodText(data.from, data.to)].filter(Boolean).join(" · ") : " "}
        onBack={() => router.back()}
      />
      <View style={[reportScreen.sheet, groundStyle(colors)]}>
        {!allowed ? <NotAvailable text="Owners, administrators and managers see campaigns and what they cost." /> : (
          <>
            <FilterRow>
              <FilterMenu name="Period" options={REPORT_PERIODS.map(value => ({ value, label: REPORT_PERIOD_LABELS[value] }))} value={period} onChange={value => setPeriod(value ?? "30d")} show={show} />
            </FilterRow>
            <ReportPage query={detail} ready={Boolean(data)} label="Loading the campaign" failed="This campaign did not load.">
              {data ? <Campaign data={data} /> : null}
            </ReportPage>
          </>
        )}
      </View>
      {sheet}
    </View>
  );
}

function Campaign({ data }: { data: MobileCampaign }) {
  const { campaign, details, entries } = data;
  const [all, setAll] = useState(false);
  const shown = all || entries.length <= ENTRIES + 1 ? entries : entries.slice(0, ENTRIES);
  const day = (value: string) => periodText(value, value);
  return (
    <>
      <Figures title="In These Days" figures={campaignFigureTiles(campaign)} note={campaign.costPerWon ? `${campaign.costPerWon} per won lead.` : undefined} />
      <RichCard title="Spend" symbol="doc">
        {entries.length ? (
          <View>
            {shown.map(entry => (
              <View key={entry.id} accessible accessibilityLabel={[periodText(entry.from, entry.to), entry.amount, entry.source, entry.note].filter(Boolean).join(", ")} style={styles.entry}>
                <View style={styles.entryText}>
                  <Text variant="body">{periodText(entry.from, entry.to)}</Text>
                  <Text variant="footnote" color="secondaryLabel">{[entry.source, entry.note].filter(Boolean).join(" · ")}</Text>
                </View>
                <Text variant="body" weight="600">{entry.amount}</Text>
              </View>
            ))}
            {shown.length < entries.length ? <ShowAll count={entries.length} onPress={() => setAll(true)} /> : null}
          </View>
        ) : <Text variant="subhead" color="secondaryLabel">No spend entered yet. Add it on the web.</Text>}
      </RichCard>
      <RichCard title="Details" symbol="flag">
        {details ? (
          <View>
            <CardRow title="Status" value={campaign.status} />
            {campaign.platform ? <CardRow title="Platform" value={campaign.platform} /> : null}
            {details.startsOn ? <CardRow title="Starts" value={day(details.startsOn)} /> : null}
            {details.endsOn ? <CardRow title="Ends" value={day(details.endsOn)} /> : null}
            {details.budget ? <CardRow title="Planned budget" value={details.budget} valueLines={2} /> : null}
            {details.owner ? <CardRow title="Owner" value={details.owner} valueLines={2} /> : null}
          </View>
        ) : <Text variant="subhead" color="secondaryLabel">Found in leads. Adding spend on the web gives it a record, then its details can be added.</Text>}
        {details?.notes ? <Text variant="body" selectable>{details.notes}</Text> : null}
      </RichCard>
      <BarCard title="Leads by Channel" symbol="target" empty="No leads yet." rows={data.channels.map(row => ({ key: row.label, ...row }))} note={data.channels.length ? "All time." : undefined} />
    </>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  entryText: { flex: 1, minWidth: 0, gap: 2 },
});
