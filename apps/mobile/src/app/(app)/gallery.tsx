import { Redirect } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { ActionTile } from "@/components/ui/action-tile";
import { IconTile, Monogram } from "@/components/ui/avatar";
import { ActionButton } from "@/components/ui/action-button";
import { HeaderButton, PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { Bubble, Composer, PropertyCardBubble, SuggestedRepliesLabel, SuggestedReplyChip, SuggestionChip } from "@/components/ui/chat";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { LargeTitleHeader, LargeTitleScreen } from "@/components/ui/large-title-screen";
import { ListRow } from "@/components/ui/list-row";
import { Photo } from "@/components/ui/photo";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { StageLabel } from "@/components/ui/stage-label";
import { BarSparkline, StatWidget } from "@/components/ui/stat-widget";
import { Text } from "@/components/ui/text";
import { appConfig } from "@/lib/app-config";
import {
  demoAccount, demoAskAi, demoChat, demoInventoryItems, demoLeadDetail, demoLeadSections, demoLeadSegments, demoNewLead, demoPipeline, demoToday,
} from "@/mocks";
import { useFinish } from "@/lib/action-done";
import { useColors } from "@/theme";
import { separatorInset } from "@/theme/tokens";

/**
 * Temporary component gallery (development builds only): every shared component with the design's
 * demo data, to compare with estateos-mobile-design/screenshots on a phone. Removed after the screens.
 */
export default function GalleryScreen() {
  if (appConfig().variant !== "development") return <Redirect href="/" />;
  return <Gallery />;
}

function Gallery() {
  const colors = useColors();
  const [segment, setSegment] = useState(0);
  const [deal, setDeal] = useState(0);
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<number>(demoLeadDetail.stageIndex);
  const [followUp, setFollowUp] = useState(true);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [question, setQuestion] = useState("");
  const nextStage = demoPipeline[stage + 1];
  const [slides, setSlides] = useState(0);
  const trySlide = async () => {
    await new Promise(resolve => { setTimeout(resolve, 900); });
    setSlides(count => count + 1);
    if (slides === 0) throw new Error("demo");
  };

  return (
    <LargeTitleScreen title="Components" subtitle="Demo data from the design. Development builds only.">
      <Block name="SlideToConfirm (first try fails, second works)">
        <SlideToConfirm label="Slide to Delete" pending="Deleting…" done="Deleted" failed="Not deleted. Slide to try again." run={trySlide} />
      </Block>
      <Block name="LargeTitleHeader">
        <View style={[styles.sample, { backgroundColor: colors.groupedBackground }]}>
          <LargeTitleHeader
            eyebrow={demoToday.eyebrow}
            title="Today"
            accessory={(
              <>
                <View style={[styles.roundButton, { backgroundColor: colors.surface }]}><Glyph name="plus" size={18} color={colors.tint} weight="semibold" /></View>
                <Monogram initials={demoToday.initials} size={36} tone="brand" />
              </>
            )}
          />
        </View>
        <LargeTitleHeader title="December" subtitle="2026 · Dubai time" />
      </Block>

      <Block name="HeaderButton">
        <View style={styles.row}>
          <HeaderButton title="Done" bold onPress={() => undefined} />
          <HeaderButton title="Cancel" onPress={() => undefined} />
          <HeaderButton symbol="filter" accessibilityLabel="Filter" onPress={() => undefined} />
          <HeaderButton symbol="plus" accessibilityLabel="New lead" onPress={() => undefined} />
          <HeaderButton symbol="compose" accessibilityLabel="New message" onPress={() => undefined} />
          <HeaderButton symbol="map" accessibilityLabel="Map" onPress={() => undefined} />
        </View>
      </Block>

      <Block name="StatWidget + BarSparkline">
        <StatWidget
          size="large"
          symbol="peopleFill"
          label="New Leads"
          labelColor="tint"
          aside={demoToday.newLeads.range}
          value={demoToday.newLeads.total}
          caption={demoToday.newLeads.perDay}
          onPress={() => undefined}
        >
          <BarSparkline
            values={demoToday.newLeads.daily}
            labels={[demoToday.newLeads.startLabel, demoToday.newLeads.bestDayLabel, demoToday.newLeads.endLabel]}
          />
        </StatWidget>
        <View style={styles.widgets}>
          <StatWidget symbol="checkCircle" label="Won" labelColor="successText" value={demoToday.won.value} caption={demoToday.won.caption} onPress={() => undefined} />
          <StatWidget symbol="trendUp" label="Negotiating" labelColor="warningText" value={demoToday.negotiating.value} caption={demoToday.negotiating.caption} onPress={() => undefined} />
        </View>
      </Block>

      <Block name="ListRow with IconTile (30)">
        <GroupedSection separatorInset={58}>
          {demoToday.upNext.map(task => (
            <ListRow
              key={task.id}
              leading={<IconTile color={task.tile} symbol={task.icon} size={30} />}
              title={task.title}
              subtitle={task.subtitle}
              subtitleVariant="footnote"
              subtitleColor={task.overdue ? "overdueText" : "secondaryLabel"}
              onPress={() => undefined}
            />
          ))}
        </GroupedSection>
      </Block>

      <Block name="SearchField + SegmentedControl">
        <SearchField value={search} onChangeText={setSearch} accessibilityLabel="Search leads" />
        <SegmentedControl values={demoLeadSegments} selectedIndex={segment} onChange={setSegment} accessibilityLabel="Stage" />
      </Block>

      <Block name="ListRow with Monogram + StageLabel">
        {demoLeadSections.map(section => (
          <GroupedSection key={section.title} header={section.title} separatorInset={separatorInset.avatar}>
            {section.leads.map(lead => (
              <ListRow
                key={lead.id}
                leading={<Monogram initials={lead.initials} />}
                title={lead.name}
                titleWeight="600"
                titleAccessory={lead.urgent ? <Glyph name="flag" size={13} color={colors.badge} /> : undefined}
                subtitle={lead.subtitle}
                trailing={<StageLabel status={lead.status} name={lead.stage} />}
                paddingVertical={10}
                onPress={() => undefined}
                accessibilityLabel={[lead.name, lead.urgent ? "urgent" : null, lead.subtitle, lead.stage].filter(Boolean).join(", ")}
              />
            ))}
          </GroupedSection>
        ))}
      </Block>

      <Block name="Monogram">
        <View style={[styles.row, styles.wrap]}>
          <Monogram initials="RD" size={36} tone="brand" />
          <Monogram initials="HA" />
          <Monogram initials="HA" size={46} />
          <Monogram initials="HA" size={48} />
          <Monogram initials={null} size={48} />
          <Monogram initials="RD" size={60} tone="brand" />
          <Monogram initials="HA" size={96} />
        </View>
      </Block>

      <Block name="ActionTile">
        <View style={styles.tiles}>
          <ActionTile symbol="message" label="message" onPress={() => undefined} />
          <ActionTile symbol="phone" label="call" onPress={() => undefined} />
          <ActionTile symbol="envelope" label="mail" onPress={() => undefined} />
          <ActionTile symbol="calendar" label="viewing" onPress={() => undefined} />
        </View>
      </Block>

      <Block name="ListRow: overline, value, tinted, chevron">
        <GroupedSection>
          <ListRow overline="mobile" title={demoLeadDetail.contact.mobile} titleColor="tint" onPress={() => undefined} accessory="none" paddingVertical={10} />
          <ListRow overline="email" title={demoLeadDetail.contact.email} titleColor="tint" onPress={() => undefined} accessory="none" paddingVertical={10} />
        </GroupedSection>
        <GroupedSection header="PIPELINE">
          <ListRow title="Stage" value={demoPipeline[stage]} />
          <ListRow
            title={nextStage ? `Move to ${nextStage}` : "Reset Stage"}
            titleColor="tint"
            accessory="none"
            onPress={() => setStage(nextStage ? stage + 1 : demoLeadDetail.stageIndex)}
          />
        </GroupedSection>
        <GroupedSection header="REQUIREMENTS">
          {demoLeadDetail.requirements.map(item => (
            <ListRow key={item.label} title={item.label} value={item.value} onPress={item.label === "Agent" ? () => undefined : undefined} />
          ))}
        </GroupedSection>
        <GroupedSection>
          <ListRow title="Schedule Follow-up" titleColor="tint" accessory="none" onPress={() => undefined} />
          <ListRow title="Mark as Lost" titleColor="destructive" accessory="none" onPress={() => undefined} />
        </GroupedSection>
      </Block>

      <Block name="ActionButton (press it: the first works, the second does not)">
        <ActionDemo />
        <ActionDemo fails />
        <ActionDemo danger />
        <ActionDemo quiet />
      </Block>

      <Block name="PrimaryButton + TintedButton">
        <View style={styles.row}>
          <PrimaryButton title="Draft Message" size="inline" grow onPress={() => undefined} />
          <TintedButton title="Not Now" size="inline" onPress={() => undefined} />
        </View>
        <View style={styles.row}>
          <TintedButton title="Share" onPress={() => undefined} />
          <PrimaryButton title="Book Viewing" grow onPress={() => undefined} />
        </View>
      </Block>

      <Block name="ListRow: switch, pop-up menu (New Lead)">
        <GroupedSection header="REQUIREMENTS">
          <View style={styles.padded}>
            <SegmentedControl values={demoNewLead.deal} selectedIndex={deal} onChange={setDeal} compact accessibilityLabel="Transaction" />
          </View>
          <ListRow title="Property type" value={demoNewLead.propertyType} accessory="popup" onPress={() => undefined} />
          <ListRow title="Budget" value={demoNewLead.budget} onPress={() => undefined} />
        </GroupedSection>
        <GroupedSection footer={demoNewLead.footer}>
          <ListRow title="Assign to" value={demoNewLead.assignTo} accessory="popup" onPress={() => undefined} />
          <ListRow title="Schedule follow-up" toggle={{ value: followUp, onValueChange: setFollowUp }} />
        </GroupedSection>
      </Block>

      <Block name="Settings rows (Account)">
        <GroupedSection>
          <ListRow leading={<Monogram initials={demoAccount.initials} size={60} tone="brand" />} leadingGap={14} title={demoAccount.name} subtitle={demoAccount.subtitle} subtitleVariant="footnote" onPress={() => undefined} />
          <ListRow title="Workspace" value={demoAccount.workspace} accessory="popup" onPress={() => undefined} />
        </GroupedSection>
        <GroupedSection separatorInset={separatorInset.iconTile}>
          {demoAccount.rows.map(row => (
            <ListRow
              key={row.id}
              leading={<IconTile color={row.tile} symbol={row.icon} />}
              leadingGap={14}
              title={row.label}
              value={row.value ?? undefined}
              onPress={() => undefined}
            />
          ))}
        </GroupedSection>
        <GroupedSection footer={demoAccount.footer}>
          <ListRow title={demoAccount.signOut} titleColor="destructive" centered accessory="none" onPress={() => undefined} />
        </GroupedSection>
      </Block>

      <Block name="Photo">
        <View style={styles.row}>
          <Photo width={56} height={56} radius={10} />
          <Photo width={64} height={64} radius={10} />
          <View style={styles.grow}><Photo width="100%" height={110} radius={16} placeholder="Townhouse photo" /></View>
        </View>
        <Text variant="footnote" color="secondaryLabel">{demoInventoryItems.length} demo listings; photos load from the server.</Text>
      </Block>

      <Block name="Chat">
        <View style={[styles.chat, { backgroundColor: colors.surface }]}>
          {demoChat.items.map(item => (item.kind === "text"
            ? <Bubble key={item.id} direction={item.direction === "in" ? "incoming" : "outgoing"} text={item.text} />
            : <PropertyCardBubble key={item.id} price={item.price} title={item.title} onPress={() => undefined} />))}
          {sent ? <Bubble direction="outgoing" text={demoChat.sentReply} status={demoChat.delivered} /> : null}
          {sent ? null : (
            <View style={styles.replies}>
              <SuggestedRepliesLabel />
              <View style={styles.row}>
                <SuggestedReplyChip label={demoChat.suggestions[0]} flex={1.4} onPress={() => setSent(true)} />
                <SuggestedReplyChip label={demoChat.suggestions[1]} flex={1} onPress={() => undefined} />
              </View>
            </View>
          )}
          <Composer
            value={message}
            onChangeText={setMessage}
            placeholder={demoChat.composerPlaceholder}
            accessibilityLabel="WhatsApp message"
            onSend={() => setMessage("")}
            onMic={() => undefined}
            onAttach={() => undefined}
          />
        </View>
      </Block>

      <Block name="Ask AI">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {demoAskAi.suggestions.map(label => <SuggestionChip key={label} label={label} onPress={() => setQuestion(label)} />)}
        </ScrollView>
        <Composer
          variant="ai"
          value={question}
          onChangeText={setQuestion}
          placeholder={demoAskAi.placeholder}
          accessibilityLabel="Ask EstateOS AI"
          onSend={() => setQuestion("")}
          onMic={() => undefined}
        />
      </Block>
    </LargeTitleScreen>
  );
}

function Block({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <Text variant="title3">{name}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  sample: { paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrap: { flexWrap: "wrap" },
  widgets: { flexDirection: "row", gap: 12 },
  tiles: { flexDirection: "row", gap: 8 },
  padded: { paddingVertical: 8, paddingHorizontal: 16 },
  grow: { flex: 1 },
  roundButton: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  chat: { borderRadius: 12, padding: 12, gap: 4 },
  replies: { gap: 6, marginTop: 6 },
});

/** The Action Button's whole way without a server: it works for a moment, then it has worked, or not. */
function ActionDemo({ fails = false, quiet = false, danger = false }: { fails?: boolean; quiet?: boolean; danger?: boolean }) {
  const finish = useFinish();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = () => {
    setBusy(true);
    setFailed(false);
    setTimeout(() => {
      setBusy(false);
      if (fails) setFailed(true);
      else finish(quiet ? "Moved" : "Saved");
    }, 1600);
  };
  return <ActionButton title={danger ? "Try the Red One" : quiet ? "Try the Quiet One" : fails ? "Try a Failure" : "Try a Success"} busyLabel={quiet ? "Moving" : "Saving"} size={quiet ? "inline" : "large"} tone={danger ? "danger" : quiet ? "quiet" : "filled"} busy={busy} failed={failed} onPress={run} />;
}
