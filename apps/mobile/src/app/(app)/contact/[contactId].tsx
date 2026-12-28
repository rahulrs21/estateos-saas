import { canEditContacts, numberChoice } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCallHistory } from "@/api/calls";
import { useContact, useContactLeads } from "@/api/contacts";
import { useMeetings } from "@/api/meetings";
import { useSubjectVideoCalls } from "@/api/video-calls";
import { TintedButton } from "@/components/ui/buttons";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { Text } from "@/components/ui/text";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { CallsCard } from "@/features/calls/calls-card";
import { placeCall } from "@/features/calls/place-call";
import { useActiveCompany } from "@/features/company/active-company";
import { askAbout } from "@/features/copilot/ask-subject";
import { LeadCard } from "@/features/leads/lead-card";
import { openLeadFromCard } from "@/features/leads/lead-transition";
import { languageName } from "@/features/leads/lead-detail-model";
import { ContactLine, LeadActions, LeadHero, RichCard, Tile, Tiles } from "@/features/leads/lead-detail-rich";
import { MeetingsCard } from "@/features/meetings/meetings-card";
import { VideoCallsCard } from "@/features/video/video-calls-card";
import { callUrl, emailUrl, whatsAppUrl } from "@/lib/contact";
import { saveToContacts } from "@/lib/phone-cards";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const open = (url: string | null) => (url ? () => { void Linking.openURL(url); } : null);

/**
 * One contact, as on the web's contact page, plus what a phone needs: call, WhatsApp and email in
 * one tap, the details, notes, and the contact's leads (the ones this member may see). Owners and
 * administrators can edit it.
 */
export default function ContactScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { contactId = "" } = useLocalSearchParams<{ contactId?: string }>();
  const { company } = useActiveCompany();
  const detail = useContact(company.id, contactId);
  const contact = detail.data?.contact;
  const leads = useContactLeads(company.id, contact);
  const subject = useMemo(() => ({ kind: "CONTACT" as const, id: contactId }), [contactId]);
  const calls = useCallHistory(company.id, subject);
  const meetings = useMeetings(company.id, "ALL", subject);
  const videoCalls = useSubjectVideoCalls(company.id, subject);
  const toast = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => new Date());

  const refresh = async () => {
    setRefreshing(true);
    try { await Promise.all([detail.refetch(), leads.refetch(), calls.refetch(), meetings.refetch(), videoCalls.refetch()]); } finally { setRefreshing(false); }
  };

  if (!contact) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <HeroHeader title="Contact" onBack={() => router.back()} />
        <View style={detail.isError ? styles.state : styles.loadingArea}>
          {detail.isError ? (
            <LoadProblem record="contact" error={detail.error} onRetry={() => { void detail.refetch(); }} />
          ) : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading the contact" />}
        </View>
      </View>
    );
  }

  const language = languageName(contact.language);
  const dial = (phone: string | null) => (callUrl(phone)
    ? () => placeCall({ subject, name: contact.name, phone, doNotCall: numberChoice(calls.data, phone)?.doNotCall })
    : null);
  const call = dial(contact.phone);
  const whatsApp = open(whatsAppUrl(contact.phone));
  const email = open(emailUrl(contact.email));
  const list = leads.data ?? [];

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={refreshing && detail.fetchStatus !== "paused"} onRefresh={refresh} tintColor="#FFFFFF" progressBackgroundColor={colors.surface} />}
      >
        <LeadHero name={contact.name} stage={contact.nationality ?? "Contact"} urgent={false} score={null} onEdit={canEditContacts(company.role) ? () => router.push({ pathname: "/contact-form", params: { contactId } }) : null} onAsk={() => askAbout("contact", contact.name)} />
        <View style={[styles.sheet, styles.sheetPadding, groundStyle(colors), { paddingBottom: 32 + insets.bottom }]}>
          <OfflineNote query={detail} />
          <LeadActions actions={[
            { symbol: "phone", label: "call", accessibilityLabel: `Call ${contact.name}`, onPress: call },
            { symbol: "message", label: "WhatsApp", accessibilityLabel: `WhatsApp ${contact.name}`, onPress: whatsApp },
            { symbol: "envelope", label: "mail", accessibilityLabel: `Email ${contact.name}`, onPress: email },
          ]} />

          <RichCard title="Details" symbol="person">
            {contact.phone ? <ContactLine symbol="phone" label="mobile" value={contact.phone} onPress={call} hint="Calls this number" /> : null}
            {contact.alternatePhone ? <ContactLine symbol="phone" label="other phone" value={contact.alternatePhone} onPress={dial(contact.alternatePhone)} hint="Calls this number" /> : null}
            {contact.email ? <ContactLine symbol="envelope" label="email" value={contact.email} onPress={email} hint="Writes an email" /> : null}
            {contact.nationality || language ? (
              <Tiles>
                {contact.nationality ? <Tile label="nationality" value={contact.nationality} /> : null}
                {language ? <Tile label="language" value={language} /> : null}
              </Tiles>
            ) : null}
            {!contact.phone && !contact.email && !contact.alternatePhone ? <Text variant="subhead" color="secondaryLabel">No phone or email</Text> : (
              <TintedButton title="Save to Phone Contacts" size="inline" onPress={() => { saveToContacts(contact).catch(() => toast("This phone could not open its contacts", "error")); }} />
            )}
          </RichCard>

          <CallsCard history={calls.data} subject={subject} phone={contact.phone} now={now} />

          <MeetingsCard list={meetings} subject={subject} name={contact.name} canSchedule now={now} />
          <VideoCallsCard list={videoCalls} subject={subject} name={contact.name} canStart now={now} />

          {contact.notes ? (
            <RichCard title="Notes" symbol="doc">
              <Text variant="body">{contact.notes}</Text>
            </RichCard>
          ) : null}

          <RichCard title="Leads" symbol="people" accessory={list.length ? <Text variant="footnote" color="secondaryLabel">{String(list.length)}</Text> : null}>
            {leads.isPending ? (
              <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading this contact's leads" />
            ) : leads.isError ? (
              <ListRow title="Try Again" subtitle="The leads did not load." subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void leads.refetch(); }} />
            ) : list.length ? (
              <View style={styles.leads}>
                {list.map(lead => (
                  <LeadCard key={lead.id} lead={lead} now={now} onPress={openLeadFromCard} />
                ))}
              </View>
            ) : (
              <Text variant="subhead" color="secondaryLabel">No leads you can see for this contact.</Text>
            )}
          </RichCard>

          {canEditContacts(company.role) ? null : <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>Only owners and administrators can edit contacts.</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The sheet reaches the end of the page, so its ground (Liquid Glass) never stops short.
  page: { flexGrow: 1 },
  sheet: { flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  sheetPadding: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  leads: { gap: 10 },
  loadingArea: { flex: 1, paddingHorizontal: space.screen, paddingTop: 20 },
  state: { flex: 1, justifyContent: "center", paddingHorizontal: space.screen },
  footnote: { textAlign: "center", marginTop: 4 },
});
