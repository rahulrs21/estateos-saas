import { CALL_OUTCOME_LABELS } from "@estateos/shared/calls";
import {
  CALL_REPORT_PERIODS, NO_LEAD_REPORT_FILTERS, REPORT_PERIOD_LABELS, REPORT_PERIODS,
  type CallReportFilters, type LeadReportFilters, type MobileCallReport, type MobileLeadReport, type ReportPeriod,
} from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCallReport, useLeadReport } from "@/api/reports";
import { useActionSheet } from "@/components/ui/action-sheet";
import { HeroHeader } from "@/components/ui/hero-header";
import { FilterPill } from "@/components/ui/pill";
import { BarSparkline } from "@/components/ui/stat-widget";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { countText, lengthText, outcomeLine, percentOf, periodText, plural, volumeLabels } from "@/features/reports/report-model";
import { BarCard, Figures, FilterMenu, FilterRow, ReportPage, reportScreen, type Bar } from "@/features/reports/report-parts";
import { percentText } from "@/features/today/today-model";
import { groundStyle, useColors } from "@/theme";
import { space } from "@/theme/tokens";

type ReportView = "leads" | "calls";
const periods = (list: readonly ReportPeriod[]) => list.map(value => ({ value, label: REPORT_PERIOD_LABELS[value] }));
const bars = (rows: { label: string; count: number }[]): Bar[] => rows.map((row, index) => ({ key: `${index}:${row.label}`, ...row }));

/** The web's two reports, view only. Owners and administrators see the company's figures, others their own. */
export default function ReportsScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const { show, sheet } = useActionSheet();
  const [view, setView] = useState<ReportView>("leads");
  const [leadFilters, setLeadFilters] = useState<LeadReportFilters>(NO_LEAD_REPORT_FILTERS);
  const [callFilters, setCallFilters] = useState<CallReportFilters>({ period: "30d", agent: null });
  const leads = useLeadReport(company.id, leadFilters, view === "leads");
  const calls = useCallReport(company.id, callFilters, view === "calls");

  // A report answers with its filter choices; they stay offered while another filter loads.
  const [options, setOptions] = useState<MobileLeadReport["options"] | null>(null);
  if (leads.data && leads.data.options !== options) setOptions(leads.data.options);
  const [agents, setAgents] = useState<MobileCallReport["agents"]>([]);
  if (calls.data?.companyWide && calls.data.agents !== agents) setAgents(calls.data.agents);

  const report = view === "leads" ? leads.data : calls.data;
  const companyWide = view === "leads" ? leads.data?.scope === "COMPANY" : calls.data?.companyWide;
  const agentName = view === "leads" ? options?.agents.find(agent => agent.id === leadFilters.agent)?.label : agents.find(agent => agent.id === callFilters.agent)?.name;
  const whose = companyWide ? agentName ?? "Whole company" : view === "leads" ? "Leads assigned to you" : "Your calls and meetings";
  const choices = (list: { id: string; label: string }[]) => list.map(item => ({ value: item.id, label: item.label }));
  const changeLeads = (next: Partial<LeadReportFilters>) => setLeadFilters(current => ({ ...current, ...next }));

  return (
    <View style={[reportScreen.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Reports" subtitle={report ? `${periodText(report.from, report.to)} · ${whose}` : " "} onBack={() => router.back()} />
      <View style={[reportScreen.sheet, groundStyle(colors)]}>
        <View style={styles.views} accessibilityRole="tablist">
          <FilterPill label="Leads" selected={view === "leads"} onPress={() => setView("leads")} />
          <FilterPill label="Calls and Meetings" selected={view === "calls"} onPress={() => setView("calls")} />
        </View>
        {view === "leads" ? (
          <>
            <FilterRow>
              <FilterMenu name="Period" options={periods(REPORT_PERIODS)} value={leadFilters.period} onChange={value => changeLeads({ period: value ?? "30d" })} show={show} />
              {options && options.agents.length > 1 ? <FilterMenu name="Agent" any="All agents" options={choices(options.agents)} value={leadFilters.agent} onChange={agent => changeLeads({ agent })} show={show} /> : null}
              {options?.sources.length ? <FilterMenu name="Source" any="All sources" options={choices(options.sources)} value={leadFilters.source} onChange={source => changeLeads({ source })} show={show} /> : null}
              {options?.stages.length ? <FilterMenu name="Stage" any="All stages" options={choices(options.stages)} value={leadFilters.stage} onChange={stage => changeLeads({ stage })} show={show} /> : null}
            </FilterRow>
            <ReportPage key="leads" query={leads} ready={Boolean(leads.data)} label="Loading the lead report" failed="The lead report did not load.">
              {leads.data ? <LeadReport report={leads.data} /> : null}
            </ReportPage>
          </>
        ) : (
          <>
            <FilterRow>
              <FilterMenu name="Period" options={periods(CALL_REPORT_PERIODS)} value={callFilters.period} onChange={value => setCallFilters(current => ({ ...current, period: value ?? "30d" }))} show={show} />
              {agents.length > 1 ? <FilterMenu name="Agent" any="Everyone" options={agents.map(agent => ({ value: agent.id, label: agent.name }))} value={callFilters.agent} onChange={agent => setCallFilters(current => ({ ...current, agent }))} show={show} /> : null}
            </FilterRow>
            <ReportPage key="calls" query={calls} ready={Boolean(calls.data)} label="Loading the calls report" failed="The calls report did not load.">
              {calls.data ? <CallReport report={calls.data} /> : null}
            </ReportPage>
          </>
        )}
      </View>
      {sheet}
    </View>
  );
}

function LeadReport({ report }: { report: MobileLeadReport }) {
  const { summary } = report;
  const labels = volumeLabels(report);
  return (
    <>
      <Figures title="Summary" figures={[
        { label: "Total Leads", value: countText(summary.total) },
        { label: "Won", value: countText(summary.won), note: `${percentText(summary.wonPercent)}% of leads` },
        { label: "Unassigned", value: countText(summary.unassigned) },
        { label: "Overdue Follow-ups", value: countText(summary.overdueFollowUps), note: "Past due now" },
      ]} />
      <RichCard title="New Leads" symbol="trendUp">
        <View accessible accessibilityLabel={`New leads per ${report.bucket}. ${labels[1]}`}>
          <BarSparkline values={report.volume.map(point => point.count)} height={72} labels={labels} />
        </View>
      </RichCard>
      <BarCard
        title="Where Leads Come From" symbol="target" empty="No leads were created in this period."
        rows={report.channels.map(row => ({ key: row.key, label: row.label, count: row.leads, line: outcomeLine(row) }))}
        note="Qualified counts leads now at Qualified or a later stage, or won. Not recorded: leads created before sources were tracked."
      />
      <BarCard
        title="Top Campaigns" symbol="flag" empty="No leads in this period came from a named campaign."
        rows={report.campaigns.map(row => ({
          key: row.key, label: row.label, count: row.leads,
          line: [row.channel, outcomeLine(row), row.spend ? `${row.spend} spent` : null, row.costPerLead ? `${row.costPerLead} per lead` : null].filter(Boolean).join(" · "),
        }))}
      />
      <BarCard title="Leads by Stage" symbol="chart" rows={bars(report.stages)} empty="No leads by stage in this period." />
      <BarCard title="Leads by Source" symbol="contacts" rows={bars(report.sources)} empty="No leads with a source in this period." />
      <BarCard title="Leads by Agent" symbol="people" rows={bars(report.agents)} empty="No assigned leads in this period." />
      <Text variant="footnote" color="secondaryLabel" style={styles.foot}>Leads count by the day they were created (Dubai time); archived leads are left out.</Text>
    </>
  );
}

function CallReport({ report }: { report: MobileCallReport }) {
  const { totals, meetings } = report;
  const calls = totals.attempts + totals.incoming + totals.inProgress;
  const outcomes = report.outcomes.filter(row => row.count).sort((a, b) => b.count - a.count);
  return (
    <>
      {report.truncated ? <Text variant="subhead" color="warningText" accessibilityRole="alert" style={styles.foot}>This period has more than 5,000 calls; the figures cover the latest 5,000. Choose a shorter period.</Text> : null}
      <Figures
        title="Summary" symbol="phone"
        figures={[
          { label: "Outgoing Attempts", value: countText(totals.attempts), note: `${countText(totals.answered)} answered${percentOf(totals.answered, totals.attempts)}` },
          { label: "Incoming Calls", value: countText(totals.incoming), note: `${countText(totals.missed)} missed${percentOf(totals.missed, totals.incoming)}` },
          { label: "Conversations", value: countText(totals.conversations), note: "Answered, with an outcome" },
          { label: "Average Call", value: lengthText(totals.averageAnsweredSeconds), note: "Answered calls" },
        ]}
        note={calls ? `${countText(report.manualCalls)} of ${plural(calls, "call")} ${report.manualCalls === 1 ? "was" : "were"} logged by hand. Call length is not a measure of quality.` : undefined}
      />
      <Figures title="Meetings" symbol="video" figures={[
        { label: "Held", value: countText(meetings.held) },
        { label: "Scheduled", value: countText(meetings.scheduled) },
        { label: "Not Attended", value: countText(meetings.noShow) },
        { label: "Cancelled", value: countText(meetings.cancelled) },
      ]} />
      <BarCard
        title="Recorded Outcomes" symbol="checkCircle" unit="call" empty="No outcomes recorded in this period."
        rows={outcomes.map(row => ({ key: row.outcome, label: CALL_OUTCOME_LABELS[row.outcome], count: row.count }))}
        note={outcomes.length ? "What agents recorded on answered calls. An outcome is not a sale." : undefined}
      />
      <BarCard
        title="By Agent" symbol="people" unit="call" empty="No calls or meetings in this period."
        rows={report.byAgent.map(row => ({
          key: row.agentId, label: row.agentName, count: row.attempts + row.incoming,
          line: [
            row.attempts ? `${countText(row.answered)} of ${plural(row.attempts, "attempt")} answered` : null,
            row.missed ? `${countText(row.missed)} missed` : null,
            plural(row.conversations, "conversation"),
            row.interested ? `${countText(row.interested)} interested` : null,
            row.viewingRequested ? plural(row.viewingRequested, "viewing request") : null,
            `${plural(row.meetings.held, "meeting")} held`,
          ].filter(Boolean).join(" · "),
        }))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  views: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: space.screen, paddingTop: 16 },
  foot: { marginHorizontal: 4 },
});
