import type { JoinedVideoCall } from "@estateos/shared/mobile";
import type { LeaveReason } from "@estateos/shared/video";
import { useKeepAwake } from "expo-keep-awake";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useVideoCallAction, useVideoCallDetail } from "@/api/video-calls";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { ask } from "@/lib/ask";
import { useLightStatusBarWhileShown } from "@/lib/status-bar";
import { colors, size } from "@/theme/tokens";

import { ChatPanel, NightButton, PeoplePanel, shareLink, WaitingGuests, type StaffTools } from "./call-panels";
import type { VideoLibrary } from "./native";
import { callLength, focusOf, soundOutputs, tileRows, tilesOf, type Person, type Tile } from "./room-model";
import { useRoom, type RoomState } from "./use-room";
import { VideoTile } from "./video-tile";

const night = colors.dark;

/** The call the member is in: the room, and what staff can do. The server decides again on every action. */
export function ActiveCall({ companyId, joined, video, library, minimised, onMinimise, onLeave }: {
  companyId: string; joined: JoinedVideoCall; video: boolean; library: VideoLibrary; minimised: boolean; onMinimise: (minimised: boolean) => void; onLeave: (reason: LeaveReason) => void;
}) {
  useKeepAwake();
  const toast = useToast();
  const detail = useVideoCallDetail(companyId, joined.call.id, { initial: joined.call });
  const action = useVideoCallAction(companyId, joined.call.id);
  const call = detail.data ?? joined.call;
  const room = useRoom({ library, connection: joined.connection, video, onLeave, onRefresh: () => { void detail.refetch(); }, onProblem: message => toast(message, "error") });
  const staff: StaffTools = {
    call,
    companyId,
    busy: action.isPending,
    act: async input => {
      try { await action.mutateAsync(input); return true; } catch (error) { toast(error instanceof ApiError ? error.message : "That did not work. Try again.", "error"); return false; }
    },
  };
  if (minimised) return <CallBar title={call.title} startedAt={call.startedAt} waiting={call.waiting.length} room={room} onOpen={() => onMinimise(false)} />;
  return <CallStage library={library} room={room} staff={staff} onMinimise={() => onMinimise(true)} />;
}

/** How long the call has lasted, by the second. */
function Elapsed({ since }: { since: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const length = callLength(since, now);
  return length ? <Text variant="footnote" maxFontSizeMultiplier={1.4} accessibilityLabel={`Call length ${length}`} style={[styles.muted, styles.figures]}>{length}</Text> : null;
}

/** The call while the member works elsewhere in the app: a small bar over every screen. */
function CallBar({ title, startedAt, waiting, room, onOpen }: { title: string; startedAt: string | null; waiting: number; room: RoomState; onOpen: () => void }) {
  const insets = useSafeAreaInsets();
  const me = room.people.find(person => person.local);
  return (
    <View pointerEvents="box-none" style={[styles.barHost, { bottom: insets.bottom + 104 }]}>
      <View style={styles.bar}>
        <PressScale accessibilityRole="button" accessibilityLabel={`Return to the call, ${title}${waiting ? `, ${waiting} waiting to join` : ""}`} onPress={onOpen} style={styles.barText}>
          <View style={[styles.barIcon, { backgroundColor: night.tint }]}><Glyph name="video" size={17} color={night.onTint} /></View>
          <View style={styles.shrink}>
            <Text variant="subhead" weight="600" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.light}>{title}</Text>
            {waiting ? <Text variant="footnote" maxFontSizeMultiplier={1.4} style={{ color: night.tint }}>{waiting === 1 ? "Someone is waiting" : `${waiting} people are waiting`}</Text>
              : room.status === "connected" ? <Elapsed since={startedAt} /> : <Text variant="footnote" maxFontSizeMultiplier={1.4} style={styles.muted}>Connecting…</Text>}
          </View>
        </PressScale>
        <RoundButton symbol={me?.micOn ? "mic" : "micOff"} label={me?.micOn ? "Mute" : "Unmute"} face={me?.micOn ? night.monogramBg : night.destructive} onPress={() => { void room.toggleMic(); }} />
        <RoundButton symbol="hangUp" label="Leave the call" face={night.destructive} onPress={room.leave} />
      </View>
    </View>
  );
}

function RoundButton({ symbol, label, face = night.monogramBg, ink = night.label, badge = 0, selected, disabled = false, onPress }: {
  symbol: SymbolName; label: string; face?: string; ink?: string; badge?: number; selected?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} new` : label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.round, { backgroundColor: face }, disabled ? styles.disabled : null]}
    >
      <Glyph name={symbol} size={21} color={ink} />
      {badge ? <View style={[styles.badge, { backgroundColor: night.tint }]}><Text variant="caption" weight="700" maxFontSizeMultiplier={1} style={{ color: night.onTint }}>{badge > 9 ? "9+" : badge}</Text></View> : null}
    </PressScale>
  );
}

type Panel = "chat" | "people";

function CallStage({ library, room, staff, onMinimise }: { library: VideoLibrary; room: RoomState; staff: StaffTools; onMinimise: () => void }) {
  const insets = useSafeAreaInsets();
  const { show, sheet } = useActionSheet();
  const toast = useToast();
  useLightStatusBarWhileShown();
  const { call } = staff;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [read, setRead] = useState(0);
  const [linkClosed, setLinkClosed] = useState(false);
  if (panel === "chat" && read !== room.chat.length) setRead(room.chat.length);

  const me = room.people.find(person => person.local);
  const unread = room.chat.slice(read).filter(line => !line.mine).length;
  const waiting = call.waiting.length;
  const tiles = tilesOf(room.people);
  const focus = focusOf(tiles, pinned);
  const connected = room.status !== "connecting";
  const alone = room.status === "connected" && room.people.length === 1;
  const handUp = Boolean(me && room.hands.includes(me.identity));

  // Back closes what is open over the call, then makes the call small. It never hangs up.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (panel) setPanel(null); else onMinimise();
      return true;
    });
    return () => subscription.remove();
  }, [panel, onMinimise]);
  // A keyboard left open by the page behind would cover the controls.
  useEffect(() => { Keyboard.dismiss(); }, []);

  const toggle = (next: Panel) => { Keyboard.dismiss(); setPanel(panel === next ? null : next); };
  const endForAll = () => ask("End the call for everyone?", "Everyone is disconnected, and the client link stops working.", [
    { text: "Keep Talking", style: "cancel" },
    { text: "End Call", style: "destructive", onPress: () => { void staff.act({ type: "end" }); } },
  ]);
  const leave = () => {
    if (!call.canManage || alone) { room.leave(); return; }
    show({ title: "Leave the call", actions: [{ label: "Leave, Others Continue", onPress: room.leave }, { label: "End Call for Everyone", destructive: true, onPress: endForAll }] });
  };
  const remove = (person: Person) => ask(`Remove ${person.name}?`, person.role === "GUEST" ? "They leave the call and cannot come back with the same link." : "They leave the call.", [
    { text: "Keep Them", style: "cancel" },
    { text: "Remove", style: "destructive", onPress: () => { void staff.act({ type: "moderate", identity: person.identity, action: "REMOVE" }); } },
  ]);
  const chooseSound = async () => {
    const { AudioSession } = library.native;
    try {
      if (Platform.OS === "ios") { await AudioSession.showAudioRoutePicker(); return; }
      const outputs = soundOutputs(await AudioSession.getAudioOutputs());
      if (!outputs.length) { toast("This phone chooses the sound output itself", "error"); return; }
      show({ title: "Sound", actions: outputs.map(output => ({ label: output.label, onPress: () => { AudioSession.selectAudioOutput(output.id).catch(() => toast("That output could not be used", "error")); } })) });
    } catch { toast("The sound output could not be changed", "error"); }
  };
  const subtitle = call.client ? `Client call with ${call.client.name}` : call.kind === "CLIENT" ? "Client call" : call.isHost ? "You are the host" : `Hosted by ${call.host.name}`;
  const tile = (item: Tile, compact = false) => (
    <VideoTile key={item.key} tile={item} library={library} rear={room.rear} hand={room.hands.includes(item.person.identity)} pinned={pinned === item.key} compact={compact} onPin={tiles.length > 1 ? () => setPinned(pinned === item.key ? null : item.key) : undefined} />
  );

  // The keyboard view sets its own bottom padding, so room for the home bar belongs to the controls.
  const below = Math.max(insets.bottom, 12);
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={12 - below} accessibilityViewIsModal style={[styles.stage, { paddingTop: insets.top + 6 }]}>
      <View style={styles.top}>
        <RoundButton symbol="chevronDown" label="Make the call small" onPress={onMinimise} />
        <View style={styles.titles}>
          <Text variant="headline" numberOfLines={1} accessibilityRole="header" maxFontSizeMultiplier={1.4} style={styles.light}>{call.title}</Text>
          <View style={styles.line}>
            <Text variant="footnote" numberOfLines={1} maxFontSizeMultiplier={1.4} style={[styles.muted, styles.shrink]}>{subtitle}</Text>
            {connected ? <Elapsed since={call.startedAt} /> : null}
          </View>
        </View>
        <RoundButton symbol="speaker" label="Sound output" disabled={!connected} onPress={() => { void chooseSound(); }} />
        <RoundButton symbol="flipCamera" label={room.rear ? "Use the front camera" : "Use the back camera"} disabled={!me?.cameraOn} onPress={() => { void room.flipCamera(); }} />
      </View>

      <View style={styles.middle}>
        {!connected ? (
          <View style={styles.connecting}><ActivityIndicator color={night.label} /><Text variant="subhead" accessibilityRole="alert" style={styles.light}>Joining the call…</Text></View>
        ) : focus ? (
          <View style={styles.rows}>
            {tile(focus)}
            {tiles.length > 1 ? <ScrollView horizontal style={styles.strip} contentContainerStyle={styles.stripContent} showsHorizontalScrollIndicator={false}>{tiles.filter(item => item.key !== focus.key).map(item => tile(item, true))}</ScrollView> : null}
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.grid} bounces={false}>
            {tileRows(tiles).map(row => <View key={row[0]?.key} style={styles.row}>{row.map(item => tile(item))}</View>)}
          </ScrollView>
        )}

        <View pointerEvents="box-none" style={styles.notes}>
          {room.status === "reconnecting" ? <Note><Text variant="subhead" weight="600" accessibilityRole="alert" style={styles.light}>Connection lost. Reconnecting…</Text></Note> : null}
          {waiting && panel !== "people" ? (
            <Note>
              <Text variant="footnote" weight="600" accessibilityRole="alert" style={styles.muted}>{waiting === 1 ? "Someone is waiting to join" : `${waiting} people are waiting to join`}</Text>
              <WaitingGuests staff={staff} />
            </Note>
          ) : null}
          {alone && !waiting && !panel && !linkClosed ? (
            <Note>
              <Text variant="subhead" weight="600" style={styles.light}>{call.link ? "Send the link to your client" : "You are the only one here"}</Text>
              <Text variant="footnote" style={styles.muted}>{call.link ? "They join from their browser, with no app or account." : "Invite a colleague to join you."}</Text>
              <View style={styles.noteButtons}>
                {call.link ? <NightButton title="Share Link" main onPress={() => shareLink(call)} /> : null}
                <NightButton title="Invite" accessibilityLabel="Invite a colleague" onPress={() => setPanel("people")} />
                <NightButton title="Close" accessibilityLabel="Close this message" onPress={() => setLinkClosed(true)} />
              </View>
            </Note>
          ) : null}
        </View>

        {panel ? (
          <View style={styles.panel}>
            <View style={styles.panelTop}>
              <Text variant="headline" accessibilityRole="header" style={styles.light}>{panel === "chat" ? "Chat" : "People"}</Text>
              <RoundButton symbol="close" label={`Close ${panel === "chat" ? "chat" : "people"}`} onPress={() => { Keyboard.dismiss(); setPanel(null); }} />
            </View>
            {panel === "chat" ? <ChatPanel lines={room.chat} onSend={room.sendChat} /> : <PeoplePanel people={room.people} hands={room.hands} staff={staff} onRemove={remove} />}
          </View>
        ) : null}
      </View>

      <View testID="call-controls" style={[styles.controls, { paddingBottom: below }]}>
        <RoundButton symbol={me?.micOn ? "mic" : "micOff"} label={me?.micOn ? "Mute" : "Unmute"} face={me?.micOn ? undefined : night.destructive} disabled={!connected} onPress={() => { void room.toggleMic(); }} />
        <RoundButton symbol={me?.cameraOn ? "video" : "videoOff"} label={me?.cameraOn ? "Stop video" : "Start video"} face={me?.cameraOn ? undefined : night.destructive} disabled={!connected} onPress={() => { void room.toggleCamera(); }} />
        <RoundButton symbol="hand" label={handUp ? "Lower hand" : "Raise hand"} face={handUp ? night.tint : undefined} ink={handUp ? night.onTint : undefined} selected={handUp} disabled={!connected} onPress={room.toggleHand} />
        <RoundButton symbol="bubbleFill" label="Chat" badge={unread} selected={panel === "chat"} disabled={!connected} onPress={() => toggle("chat")} />
        <RoundButton symbol="people" label="People" badge={waiting} selected={panel === "people"} disabled={!connected} onPress={() => toggle("people")} />
        <RoundButton symbol="hangUp" label="Leave the call" face={night.destructive} onPress={leave} />
      </View>
      {sheet}
    </KeyboardAvoidingView>
  );
}

const Note = ({ children }: { children: ReactNode }) => <View style={styles.note}>{children}</View>;

const styles = StyleSheet.create({
  stage: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 500, elevation: 500, backgroundColor: night.groupedBackground },
  light: { color: night.label },
  muted: { color: night.secondaryLabel },
  figures: { fontVariant: ["tabular-nums"] },
  shrink: { flexShrink: 1, minWidth: 0 },
  disabled: { opacity: 0.4 },
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  titles: { flex: 1, minWidth: 0, gap: 1 },
  line: { flexDirection: "row", gap: 8 },
  middle: { flex: 1 },
  connecting: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  rows: { flex: 1, gap: 8, paddingHorizontal: 12 },
  grid: { flexGrow: 1, gap: 8, paddingHorizontal: 12 },
  row: { flex: 1, flexDirection: "row", gap: 8 },
  strip: { flexGrow: 0 },
  stripContent: { gap: 8 },
  notes: { position: "absolute", top: 8, left: 20, right: 20, gap: 8 },
  note: { gap: 6, padding: 14, borderRadius: 18, borderCurve: "continuous", backgroundColor: night.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: night.monogramBg },
  noteButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 6 },
  panel: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden", backgroundColor: night.surface },
  panelTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingStart: 16, paddingEnd: 8, paddingVertical: 6 },
  controls: { flexDirection: "row", justifyContent: "space-evenly", paddingHorizontal: 8, paddingTop: 12 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  barHost: { position: "absolute", left: 16, right: 16, zIndex: 400, elevation: 400, alignItems: "center" },
  bar: { width: "100%", maxWidth: 420, flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderRadius: 32, backgroundColor: night.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: night.monogramBg },
  barText: { flex: 1, minWidth: 0, minHeight: size.touch, flexDirection: "row", alignItems: "center", gap: 10 },
  barIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
