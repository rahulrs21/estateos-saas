import {
  CAMPAIGN_PLATFORM_CHOICES, CAMPAIGN_STATUS_CHOICES, NO_CAMPAIGN_FILTERS, REPORT_PERIOD_LABELS, REPORT_PERIODS, seesCampaigns,
  type CampaignFilters, type MobileCampaignRow, type ReportPeriod,
} from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCampaigns } from "@/api/reports";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Glyph } from "@/components/ui/glyph";
import { HeroHeader } from "@/components/ui/hero-header";
import { MenuPill } from "@/components/ui/pill";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { campaignFigureTiles, outcomeLine, periodText, plural } from "@/features/reports/report-model";
import { Figures, FilterMenu, FilterRow, NotAvailable, ReportPage, reportScreen } from "@/features/reports/report-parts";
import { groundStyle, useColors } from "@/theme";

/** What each campaign cost and brought in, view only: campaigns and spend are added and changed on the web. */
export default function MarketingScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const allowed = seesCampaigns(company.role);
  const { show, sheet } = useActionSheet();
  const [filters, setFilters] = useState<CampaignFilters>(NO_CAMPAIGN_FILTERS);
  const list = useCampaigns(company.id, filters, allowed);
  const { data } = list;
  const filtering = filters.status !== null || filters.platform !== null;
  const change = (next: Partial<CampaignFilters>) => setFilters(current => ({ ...current, ...next }));

  return (
    <View style={[reportScreen.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Marketing" subtitle={data ? `${plural(data.campaigns.length, "campaign")} · ${periodText(data.from, data.to)}` : allowed ? " " : undefined} onBack={() => router.back()} />
      <View style={[reportScreen.sheet, groundStyle(colors)]}>
        {!allowed ? <NotAvailable text="Owners, administrators and managers see campaigns and what they cost." /> : (
          <>
            <FilterRow>
              {filtering ? <MenuPill plain name="Clear" onPress={() => change({ status: null, platform: null })} /> : null}
              <FilterMenu name="Period" options={REPORT_PERIODS.map(value => ({ value, label: REPORT_PERIOD_LABELS[value] }))} value={filters.period} onChange={value => change({ period: value ?? "30d" })} show={show} />
              <FilterMenu name="Status" any="Any status" options={CAMPAIGN_STATUS_CHOICES} value={filters.status} onChange={status => change({ status })} show={show} />
              <FilterMenu name="Platform" any="All platforms" options={CAMPAIGN_PLATFORM_CHOICES} value={filters.platform} onChange={platform => change({ platform })} show={show} />
            </FilterRow>
            <ReportPage query={list} ready={Boolean(data)} label="Loading campaigns" failed="Campaigns did not load.">
              {data?.campaigns.length ? (
                <>
                  <Figures title="All Campaigns" figures={campaignFigureTiles(data.totals)} />
                  {data.campaigns.map(row => <CampaignCard key={row.key} row={row} period={filters.period} />)}
                  <Text variant="footnote" color="secondaryLabel" style={styles.foot}>
                    Leads created in these days (Dubai time), and the share of spend in them. Spend is never converted between currencies. Campaigns found in leads count as active until given a status. Add campaigns and spend on the web.
                  </Text>
                </>
              ) : (
                <View style={styles.state}>
                  <Text variant="title3" color="secondaryLabel">{filtering ? "No Results" : "No Campaigns"}</Text>
                  <Text variant="subhead" color="secondaryLabel" style={styles.center}>
                    {filtering ? "Change or clear the filters." : "A campaign appears here when a lead arrives with its name, or when one is added on the web."}
                  </Text>
                </View>
              )}
            </ReportPage>
          </>
        )}
      </View>
      {sheet}
    </View>
  );
}

function CampaignCard({ row, period }: { row: MobileCampaignRow; period: ReportPeriod }) {
  const colors = useColors();
  const state = row.status ?? "Found in leads";
  const about = [row.platform, row.channel].filter(Boolean).join(" · ");
  const money = [row.spend ? `${row.spend} spent` : "No spend in these days", row.costPerLead ? `${row.costPerLead} per lead` : null].filter(Boolean).join(" · ");
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[row.name, state, about, plural(row.leads, "lead"), outcomeLine(row), money].filter(Boolean).join(", ")}
      onPress={() => router.push({ pathname: "/campaign", params: { key: row.key, name: row.name, period } })}
    >
      <RichCard>
        <View style={styles.head}>
          <View style={styles.grow}>
            <Text variant="headline" numberOfLines={2}>{row.name}</Text>
            <Text variant="footnote" color="secondaryLabel">{[state, about].filter(Boolean).join(" · ")}</Text>
          </View>
          <View style={styles.leads}>
            <Text variant="title2" weight="700">{row.leads.toLocaleString("en-GB")}</Text>
            <Text variant="footnote" color="secondaryLabel">{row.leads === 1 ? "lead" : "leads"}</Text>
          </View>
          <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" />
        </View>
        <View style={styles.lines}>
          <Text variant="subhead">{money}</Text>
          <Text variant="subhead" color="secondaryLabel">{outcomeLine(row)}</Text>
        </View>
      </RichCard>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  leads: { alignItems: "flex-end" },
  lines: { gap: 2 },
  foot: { marginHorizontal: 4 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
});
