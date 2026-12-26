import type { MobileVideoCallDetail } from "@estateos/shared/mobile";
import { MAX_CHAT, memberIdentity, type ChatLine } from "@estateos/shared/video";
import { formatDubaiTime } from "@estateos/shared/leads";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, ScrollView, Share, StyleSheet, TextInput, View } from "react-native";

import type { VideoCallAction } from "@/api/video-calls";
import { Monogram } from "@/components/ui/avatar";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { MAX_TEXT_SCALE } from "@/lib/text-scale";
import { colors, inputText } from "@/theme/tokens";

import { ColleagueList } from "./colleague-list";
import type { Person } from "./room-model";

/* What opens over the call: who is there, and the chat. Always dark, like the call itself. */

const night = colors.dark;

/** What a member can do in the call. The server checks each again. */
export interface StaffTools {
  call: MobileVideoCallDetail;
  companyId: string;
  busy: boolean;
  act: (action: VideoCallAction) => Promise<boolean>;
}

export function NightButton({ title, onPress, disabled = false, main = false, accessibilityLabel }: { title: string; onPress: () => void; disabled?: boolean; main?: boolean; accessibilityLabel?: string }) {
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={[styles.button, { backgroundColor: main ? night.tint : night.monogramBg }, disabled ? styles.disabled : null]}
    >
      <Text variant="subhead" weight="600" style={{ color: main ? night.onTint : night.label }}>{title}</Text>
    </PressScale>
  );
}

function RowButton({ symbol, label, color = night.label, onPress, disabled = false }: { symbol: SymbolName; label: string; color?: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.rowButton, disabled ? styles.disabled : null]}>
      <Glyph name={symbol} size={19} color={color} />
    </Pressable>
  );
}

function PersonRow({ name, detail, children, faded = false }: { name: string; detail?: string | null; children?: ReactNode; faded?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={faded ? styles.faded : null}><Monogram initials={leadRowInitials(name) || null} size={36} tone="soft" /></View>
      <View style={styles.grow}>
        <Text variant="body" numberOfLines={1} style={styles.light}>{name}</Text>
        {detail ? <Text variant="footnote" numberOfLines={1} style={styles.muted}>{detail}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const Heading = ({ children }: { children: string }) => <Text variant="footnote" weight="600" accessibilityRole="header" style={styles.muted}>{children}</Text>;

/** Guests at the door: they join only when a member lets them in. */
export function WaitingGuests({ staff }: { staff: StaffTools }) {
  return staff.call.waiting.map(guest => (
    <PersonRow key={guest.id} name={guest.name}>
      <NightButton title="Let In" main disabled={staff.busy} accessibilityLabel={`Let ${guest.name} in`} onPress={() => { void staff.act({ type: "guest", guestId: guest.id, decision: "ADMIT" }); }} />
      <RowButton symbol="close" label={`Refuse ${guest.name}`} disabled={staff.busy} onPress={() => { void staff.act({ type: "guest", guestId: guest.id, decision: "DENY" }); }} />
    </PersonRow>
  ));
}

export function PeoplePanel({ people, hands, staff, onRemove }: { people: readonly Person[]; hands: readonly string[]; staff: StaffTools; onRemove: (person: Person) => void }) {
  const [chosen, setChosen] = useState<string[] | null>(null);
  const { call } = staff;
  const here = new Set(people.map(person => person.identity));
  const away = call.invitees.filter(row => !here.has(memberIdentity(row.membershipId)));
  return (
    <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {call.waiting.length ? <><Heading>Waiting to Join</Heading><WaitingGuests staff={staff} /></> : null}
      <Heading>{`In the Call (${people.length})`}</Heading>
      {people.map(person => (
        <PersonRow key={person.identity} name={`${person.name}${person.local ? " (you)" : ""}`} detail={person.role === "HOST" ? "Host" : person.role === "GUEST" ? "Guest" : null}>
          {hands.includes(person.identity) ? <View accessible accessibilityLabel="Hand raised"><Glyph name="hand" size={18} color={night.warningText} /></View> : null}
          {call.canManage && !person.local ? (
            <>
              <RowButton symbol={person.micOn ? "mic" : "micOff"} label={person.micOn ? `Mute ${person.name}` : `${person.name} is muted`} color={person.micOn ? night.label : night.destructive} disabled={!person.micOn || staff.busy} onPress={() => { void staff.act({ type: "moderate", identity: person.identity, action: "MUTE" }); }} />
              <RowButton symbol="close" label={`Remove ${person.name} from the call`} color={night.destructive} disabled={staff.busy} onPress={() => onRemove(person)} />
            </>
          ) : (
            <View accessible accessibilityLabel={person.micOn ? "Microphone on" : "Microphone off"} style={styles.rowButton}><Glyph name={person.micOn ? "mic" : "micOff"} size={18} color={person.micOn ? night.secondaryLabel : night.destructive} /></View>
          )}
        </PersonRow>
      ))}

      {away.length ? <Heading>Not in the Call</Heading> : null}
      {away.map(row => (
        <PersonRow key={row.membershipId} name={row.name} faded detail={row.ringing ? "Ringing" : row.status === "DECLINED" ? "Declined" : row.joinedAt ? "Left" : "Not here yet"}>
          {row.ringing ? null : <NightButton title="Ring" accessibilityLabel={`Ring ${row.name}`} disabled={staff.busy} onPress={() => { void staff.act({ type: "invite", membershipIds: [row.membershipId] }); }} />}
        </PersonRow>
      ))}

      {chosen ? (
        <View style={styles.block}>
          <Heading>Invite Colleagues</Heading>
          <ColleagueList companyId={staff.companyId} exclude={[call.me.membershipId, call.host.membershipId, ...call.invitees.map(row => row.membershipId)]} chosen={chosen} onChange={setChosen} night />
          <View style={styles.buttons}>
            <NightButton title="Cancel" onPress={() => setChosen(null)} />
            <NightButton title="Call Now" main disabled={!chosen.length || staff.busy} onPress={() => { void staff.act({ type: "invite", membershipIds: chosen }).then(done => { if (done) setChosen(null); }); }} />
          </View>
        </View>
      ) : (
        <View style={styles.buttons}>
          <NightButton title="Invite Colleagues" onPress={() => setChosen([])} />
          {call.link ? <NightButton title="Share Client Link" onPress={() => shareLink(call)} /> : null}
        </View>
      )}
    </ScrollView>
  );
}

/** The member sends the link themselves, from the app they choose. */
export function shareLink(call: Pick<MobileVideoCallDetail, "inviteText" | "link">) {
  const message = call.inviteText ?? call.link;
  if (message) Share.share({ message }).catch(() => undefined);
}

/** Chat lives only while the call is open: it goes through the room and is never stored. */
export function ChatPanel({ lines, onSend }: { lines: readonly ChatLine[]; onSend: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  async function send() {
    const message = text.trim();
    if (!message) return;
    setText("");
    if (!(await onSend(message))) setText(current => current || message);
  }
  return (
    <View style={styles.grow}>
      <ScrollView ref={list} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
        {lines.length ? null : <Text variant="subhead" style={[styles.muted, styles.center]}>Everyone in the call sees these messages. They are not saved.</Text>}
        {lines.map(line => (
          <View key={line.id} accessible style={[styles.message, line.mine ? styles.mine : null]}>
            <Text variant="caption" style={styles.muted}>{`${line.mine ? "You" : line.name}${line.role === "GUEST" && !line.mine ? " (guest)" : ""} · ${formatDubaiTime(new Date(line.at).toISOString())}`}</Text>
            <View style={[styles.bubble, { backgroundColor: line.mine ? night.tint : night.chatIncoming }]}>
              <Text variant="body" selectable style={{ color: line.mine ? night.onTint : night.label }}>{line.text}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.compose}>
        <TextInput
          value={text}
          onChangeText={setText}
          maxLength={MAX_CHAT}
          multiline
          placeholder="Write to everyone"
          placeholderTextColor={night.placeholder}
          accessibilityLabel="Message"
          maxFontSizeMultiplier={MAX_TEXT_SCALE}
          style={[inputText, styles.input]}
        />
        <PressScale accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !text.trim() }} disabled={!text.trim()} onPress={() => { void send(); }} style={[styles.send, { backgroundColor: night.tint }, text.trim() ? null : styles.disabled]}>
          <Glyph name="arrowUp" size={18} color={night.onTint} weight="bold" />
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  light: { color: night.label },
  muted: { color: night.secondaryLabel },
  center: { textAlign: "center", paddingVertical: 32 },
  content: { padding: 16, gap: 12 },
  block: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  rowButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  faded: { opacity: 0.55 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 4 },
  button: { minHeight: 40, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  message: { alignItems: "flex-start", gap: 4 },
  mine: { alignItems: "flex-end" },
  bubble: { maxWidth: "85%", borderRadius: 16, borderCurve: "continuous", paddingHorizontal: 12, paddingVertical: 8 },
  compose: { flexDirection: "row", alignItems: "flex-end", gap: 10, padding: 12 },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, color: night.label, backgroundColor: night.chatIncoming },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
