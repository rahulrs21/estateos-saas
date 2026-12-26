import type { CallSubject } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { useSubjectVideoCalls } from "@/api/video-calls";
import { TintedButton } from "@/components/ui/buttons";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { RichCard } from "@/features/leads/lead-detail-rich";

import { VideoCallRow } from "./video-call-row";

const SHOWN = 3;

/** Video calls with this customer, newest first, with "Call Now" and "Schedule". Nothing while they load. */
export function VideoCallsCard({ list, subject, name, canStart, now }: { list: ReturnType<typeof useSubjectVideoCalls>; subject: CallSubject; name: string; canStart: boolean; now: Date }) {
  if (!list.data) {
    return list.isError ? (
      <RichCard title="Video Calls" symbol="video">
        <ListRow title="Try Again" subtitle="The video calls did not load." subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
      </RichCard>
    ) : null;
  }
  const { calls, configured } = list.data;
  // Without a video service there is nothing to start; calls already held still show.
  if (!configured && !calls.length) return null;
  const open = (when: "NOW" | "LATER") => router.push({ pathname: "/video-call-form", params: { type: "CLIENT", kind: subject.kind, id: subject.id, name, when } });
  return (
    <RichCard title="Video Calls" symbol="video">
      {calls.slice(0, SHOWN).map(call => <VideoCallRow key={call.id} call={call} now={now} plain />)}
      {calls.length ? null : <Text variant="subhead" color="secondaryLabel">No video calls yet</Text>}
      {calls.length > SHOWN ? <TintedButton title="See All Video Calls" size="inline" onPress={() => router.push("/video-calls")} /> : null}
      {canStart && configured ? (
        <View style={styles.buttons}>
          <TintedButton title="Call Now" size="inline" grow accessibilityHint="Starts a video call you can invite the client to" onPress={() => open("NOW")} />
          <TintedButton title="Schedule" size="inline" grow accessibilityHint="Plans a video call" onPress={() => open("LATER")} />
        </View>
      ) : null}
    </RichCard>
  );
}

const styles = StyleSheet.create({ buttons: { flexDirection: "row", gap: 8 } });
