import { DEAL_PARTY_LABELS, DEAL_STAGE_LABELS, DEAL_TYPE_LABELS, FEE_STATUS_LABELS, formatPrice, SHARE_STATUS_LABELS, STAGES_BY_TYPE, type DealStage } from "@estateos/shared/deals";
import { formatLeadDate } from "@estateos/shared/leads";
import {
  canAddDealPerson, DEAL_DECISION_TEXT, dealAmount, dealDecisionEffect, dealDecisionRequest, dealDecisions, dealPapersProgress, dealPriceLabel, dealStageChoices, feePayerLabel, nextDealStage,
  type DealDecision, type MobileDealDetail,
} from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { isDealId, papersMissing, useChangeDeal, useDeal, type DealChange } from "@/api/deals";
import { ActionButton } from "@/components/ui/action-button";
import { useActionSheet } from "@/components/ui/action-sheet";
import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { CardRow } from "@/components/ui/rich-form";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { dealState } from "@/features/deals/deal-row";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { useFinish } from "@/lib/action-done";
import { ask } from "@/lib/ask";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** How much of the history shows before "Show All". */
const EVENTS_SHOWN = 6;

/** One deal: its stage, terms, people, papers, commission and history. The server decides what this member sees and may change. */
export default function DealScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { dealId = "" } = useLocalSearchParams<{ dealId: string }>();
  const { company } = useActiveCompany();
  const query = useDeal(company.id, dealId);
  const deal = query.data?.deal;
  const [refreshing, setRefreshing] = useState(false);
  const missing = !isDealId(dealId);
  const refresh = async () => {
    setRefreshing(true);
    try { await query.refetch(); } finally { setRefreshing(false); }
  };
  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title={deal?.client ?? "Deal"}
        titleLines={2}
        subtitle={deal ? `${deal.reference} · ${DEAL_TYPE_LABELS[deal.type]}` : " "}
        onBack={() => router.back()}
        actions={deal?.canEdit && deal.status === "OPEN" ? <HeroButton symbol="compose" label="Edit terms" onPress={() => router.push({ pathname: "/deal-form", params: { dealId } })} /> : undefined}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing && query.fetchStatus !== "paused"} onRefresh={refresh} enabled={Boolean(deal)} tintColor={colors.secondaryLabel} />}
        >
          <OfflineNote query={query} />
          {query.data ? <Deal data={query.data} companyId={company.id} dealId={dealId} /> : missing || query.isError ? (
            <LoadProblem record="deal" missing={missing} error={query.error} onRetry={() => { void query.refetch(); }} />
          ) : waitsForInternet(query) ? <NoInternet onRetry={() => { void query.refetch(); }} /> : <DetailSkeleton label="Loading the deal" />}
        </ScrollView>
      </View>
    </View>
  );
}

function Deal({ data, companyId, dealId }: { data: MobileDealDetail; companyId: string; dealId: string }) {
  const toast = useToast();
  const finish = useFinish();
  /** Which button the running change belongs to, so that one says it works. */
  const [running, setRunning] = useState<"stage" | "decision" | null>(null);
  const { show, sheet } = useActionSheet();
  const change = useChangeDeal(companyId, dealId);
  const [allEvents, setAllEvents] = useState(false);
  const { deal, administers, commission, documents, events } = data;
  const state = dealState(deal);
  const papers = dealPapersProgress(documents, deal);
  const decisions = dealDecisions(deal, administers);
  const next = nextDealStage(deal);
  const others = dealStageChoices(deal).filter(stage => stage !== next);

  /** Saves one change. When only papers are missing, the member decides whether to go on without them. */
  function save(request: DealChange, done: string, anyway: string | null = null) {
    if (change.isPending) return;
    setRunning(request.path === "parties" || request.path.startsWith("parties/") ? null : request.body.action === "STAGE" ? "stage" : "decision");
    change.mutate(request, {
      onSuccess: () => finish(done),
      onError: error => {
        if (anyway && papersMissing(error)) {
          ask("Documents are missing", `${error.message} You can go on and add them later.`, [
            { text: "Not Now", style: "cancel" },
            { text: anyway, main: true, onPress: () => save({ ...request, body: { ...request.body, acceptMissing: true } }, done) },
          ]);
          return;
        }
        ask("The deal was not changed", error instanceof ApiError ? error.message : "Try again in a moment.");
      },
    });
  }
  const moveTo = (stage: DealStage) => save({ path: "move", body: { action: "STAGE", revision: deal.revision, stage } }, `Moved to ${DEAL_STAGE_LABELS[stage]}`, "Move Anyway");
  function decide(decision: DealDecision) {
    if (decision !== "WIN" && decision !== "REQUEST") { router.push({ pathname: "/deal-decision", params: { dealId, decision } }); return; }
    const text = DEAL_DECISION_TEXT[decision];
    const request = dealDecisionRequest(decision, deal.revision, { reason: null, note: "", loseLead: false, acceptMissing: false });
    if (!request.ok) return;
    ask(decision === "WIN" ? "Mark this deal won?" : "Ask for approval?", dealDecisionEffect(deal, decision), [
      { text: "Cancel", style: "cancel" },
      { text: text.button, main: true, onPress: () => save({ path: request.path, body: request.body }, text.done, `${text.button} Anyway`) },
    ]);
  }
  const removePerson = (party: MobileDealDetail["deal"]["parties"][number]) => ask(`Remove ${party.name}?`, "They are taken off this deal. The history keeps a line about it.", [
    { text: "Cancel", style: "cancel" },
    { text: "Remove", style: "destructive", main: true, onPress: () => save({ path: `parties/${party.id}/remove`, body: {} }, "Person removed") },
  ]);
  const contact = (name: string, phone: string | null, email: string | null, remove: (() => void) | null) => {
    const go = (url: string) => () => { Linking.openURL(url).catch(() => toast("This phone could not open it", "error")); };
    const actions = [
      ...(phone ? [{ label: `Call ${phone}`, onPress: go(`tel:${phone.replace(/[^+\d]/g, "")}`) }] : []),
      ...(email ? [{ label: `Email ${email}`, onPress: go(`mailto:${encodeURIComponent(email)}`) }] : []),
      ...(remove ? [{ label: "Remove from Deal", destructive: true, onPress: remove }] : []),
    ];
    return actions.length ? () => show({ title: name, actions }) : undefined;
  };
  const main = decisions.find(decision => decision === "WIN" || decision === "REQUEST");

  return (
    <>
      {deal.winRequested ? (
        <RichCard title="Waiting for Approval" symbol="shield">
          <Text variant="subhead" color="secondaryLabel">
            {administers ? `${deal.winRequestedBy ?? "The agent"} asked for this deal to be marked won.` : "An owner or administrator decides whether this deal is won."}
          </Text>
        </RichCard>
      ) : null}

      <RichCard title="Stage" symbol="flag" accessory={<Text variant="footnote" weight="600" color={state.color}>{state.text}</Text>}>
        {deal.status === "LOST" ? (
          <Text variant="subhead" color="secondaryLabel">{`Fell through at ${DEAL_STAGE_LABELS[deal.stage]}${deal.lostReason ? `: ${deal.lostReason.toLowerCase()}` : ""}.`}</Text>
        ) : <Stages deal={deal} />}
        {next ? <ActionButton title={`Move to ${DEAL_STAGE_LABELS[next]}`} busyLabel="Moving" size="inline" busy={change.isPending && running === "stage"} disabled={change.isPending} onPress={() => moveTo(next)} /> : null}
        {main ? <ActionButton title={DEAL_DECISION_TEXT[main].button} busyLabel="Saving" size="inline" tone={next ? "quiet" : "filled"} symbol={next ? "checkmark" : "arrowRight"} busy={change.isPending && running === "decision"} disabled={change.isPending} onPress={() => decide(main)} /> : null}
        {others.length ? (
          <CardRow title="Move to another stage" tone="tint" onPress={() => show({ title: "Move to", actions: others.map(stage => ({ label: DEAL_STAGE_LABELS[stage], onPress: () => moveTo(stage) })) })} />
        ) : null}
        {decisions.includes("DECLINE") ? <CardRow title="Decline the request" tone="tint" onPress={() => decide("DECLINE")} /> : null}
        {decisions.includes("LOSE") ? <CardRow title="Deal fell through" tone="destructive" onPress={() => decide("LOSE")} /> : null}
        {decisions.includes("REOPEN") ? <TintedButton title="Reopen Deal" size="inline" onPress={() => decide("REOPEN")} /> : null}
      </RichCard>

      <RichCard title="Terms" symbol="doc">
        <CardRow title={dealPriceLabel(deal.type)} value={dealAmount(deal)} valueLines={2} />
        <CardRow title="Deposit" value={deal.deposit === null ? "Not set" : formatPrice(deal.deposit, deal.currency)} />
        <CardRow title="Completion" value={deal.expectedCompletion ? formatLeadDate(deal.expectedCompletion) : "Not set"} />
        {deal.notes ? <Text variant="body" selectable>{deal.notes}</Text> : null}
      </RichCard>

      <RichCard title="Property" symbol="building">
        <Text variant="body" weight="600">{deal.property}</Text>
        <Text variant="footnote" color="secondaryLabel">{deal.propertyNote}</Text>
        {deal.propertyId ? <CardRow title="Open property" tone="tint" onPress={() => router.push({ pathname: "/property/[propertyId]", params: { propertyId: deal.propertyId! } })} /> : null}
      </RichCard>

      <RichCard title="People" symbol="people">
        <View style={styles.rows}>
          <ListRow
            title={deal.client}
            subtitle={deal.lead.canOpen ? `Client (${deal.type === "RENTAL" ? "tenant" : "buyer"}) · Opens the lead` : "This lead belongs to a colleague."}
            subtitleVariant="footnote"
            accessory={deal.lead.canOpen ? undefined : "none"}
            onPress={deal.lead.canOpen ? () => router.push({ pathname: "/lead/[leadId]", params: { leadId: deal.leadId } }) : undefined}
          />
          {deal.parties.map(party => {
            const press = contact(party.name, party.phone, party.email, deal.canEdit ? () => removePerson(party) : null);
            return (
              <ListRow
                key={party.id}
                title={party.name}
                subtitle={[DEAL_PARTY_LABELS[party.role], party.company, party.phone, party.email].filter(Boolean).join(" · ")}
                subtitleVariant="footnote"
                subtitleLines={2}
                accessory={press ? undefined : "none"}
                onPress={press}
              />
            );
          })}
        </View>
        {canAddDealPerson(deal) ? <TintedButton title="Add Person" size="inline" onPress={() => router.push({ pathname: "/deal-person", params: { dealId } })} /> : null}
        <CardRow
          title="Responsible"
          value={deal.agent}
          onPress={administers ? () => show({
            title: "Responsible agent",
            actions: data.members.map(member => ({
              label: member.name, selected: member.id === deal.agentId,
              onPress: () => { if (member.id !== deal.agentId) save({ path: "agent", method: "PATCH", body: { revision: deal.revision, membershipId: member.id } }, `Given to ${member.name}`); },
            })),
          }) : undefined}
        />
      </RichCard>

      <RichCard title="Documents" symbol="shield" accessory={<Text variant="footnote" color="secondaryLabel">{`${papers.received} of ${papers.needed} received`}</Text>}>
        <Text variant="subhead" color={papers.missing.length ? "warningText" : "secondaryLabel"}>{papers.missing.length ? `Missing for this stage: ${papers.missing.join(", ")}.` : "Nothing is missing for this stage."}</Text>
        <CardRow title={documents.canOpen ? "Add and open documents" : "See the checklist"} tone="tint" onPress={() => router.push({ pathname: "/deal-documents", params: { dealId } })} />
      </RichCard>

      {commission.view === "ALL" ? (
        <RichCard title="Commission" symbol="chart">
          {commission.fees.map(fee => (
            <View key={fee.id} style={styles.fee}>
              <CardRow title={feePayerLabel(fee.payer)} value={FEE_STATUS_LABELS[fee.status]} />
              <Text variant="title3" weight="700">{formatPrice(fee.amount, deal.currency)}</Text>
              <Text variant="footnote" color="secondaryLabel">
                {[fee.vat ? `plus ${formatPrice(fee.vat, deal.currency)} VAT` : null, fee.partner ? `${fee.partnerName ?? "Partner"} ${formatPrice(fee.partner, deal.currency)}` : null, `agency keeps ${formatPrice(fee.agency, deal.currency)}`].filter(Boolean).join(" · ")}
              </Text>
              {fee.shares.map(share => <CardRow key={share.id} title={share.name} value={`${formatPrice(share.amount, deal.currency)} · ${SHARE_STATUS_LABELS[share.status]}`} valueLines={2} />)}
            </View>
          ))}
          <Text variant="footnote" color="secondaryLabel">{commission.fees.length ? "Fees are changed on the EstateOS website." : "No fee recorded yet. Fees are added on the EstateOS website."}</Text>
        </RichCard>
      ) : commission.shares.length ? (
        <RichCard title="Your Commission" symbol="chart">
          {commission.shares.map(share => <CardRow key={share.id} title={formatPrice(share.amount, deal.currency)} value={SHARE_STATUS_LABELS[share.status]} />)}
        </RichCard>
      ) : null}

      <RichCard title="History" symbol="clock">
        {deal.canEdit ? <TintedButton title="Add Note" size="inline" onPress={() => router.push({ pathname: "/deal-note", params: { dealId } })} /> : null}
        {(allEvents ? events : events.slice(0, EVENTS_SHOWN)).map(event => (
          <View key={event.id} style={styles.event} accessible>
            <Text variant="subhead" weight="600">{event.title}</Text>
            {event.detail ? <Text variant="subhead" color="secondaryLabel">{event.detail}</Text> : null}
            {event.note ? <Text variant="body">{event.note}</Text> : null}
            <Text variant="footnote" color="secondaryLabel">{`${formatLeadDate(event.createdAt, true)} · ${event.actor}`}</Text>
          </View>
        ))}
        {!allEvents && events.length > EVENTS_SHOWN ? <CardRow title={`Show all ${events.length}`} tone="tint" onPress={() => setAllEvents(true)} /> : null}
      </RichCard>

      <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>{`Created ${formatLeadDate(deal.createdAt)} by ${deal.createdBy}. EstateOS records money owed and paid; it never moves any.`}</Text>
      {sheet}
    </>
  );
}

/** Every stage of this kind of deal, those behind it ticked. */
function Stages({ deal }: { deal: MobileDealDetail["deal"] }) {
  const colors = useColors();
  const stages = STAGES_BY_TYPE[deal.type];
  const current = stages.indexOf(deal.stage);
  return (
    <View style={styles.stages}>
      {stages.map((stage, index) => {
        const done = deal.status === "WON" || index < current;
        const here = deal.status === "OPEN" && index === current;
        return (
          <View key={stage} style={styles.stage} accessible accessibilityLabel={`${DEAL_STAGE_LABELS[stage]}, ${done ? "done" : here ? "current stage" : "not yet"}`}>
            <Glyph name={done ? "checkCircle" : "circle"} size={18} color={done || here ? colors.tint : colors.chevron} weight={here ? "bold" : undefined} />
            <Text variant="subhead" weight={here ? "700" : "400"} color={done || here ? "label" : "secondaryLabel"} style={styles.shrink}>{DEAL_STAGE_LABELS[stage]}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  /** The rows bring their own side padding; the card has it already. */
  rows: { marginHorizontal: -space.rowHorizontal },
  stages: { gap: 10 },
  stage: { flexDirection: "row", alignItems: "center", gap: 10 },
  fee: { gap: 2 },
  event: { gap: 2 },
  footnote: { textAlign: "center", marginTop: 4 },
});
