import { meetingsForCard, type CallSubject } from "@estateos/shared/mobile";
import { router } from "expo-router";

import type { useMeetings } from "@/api/meetings";
import { TintedButton } from "@/components/ui/buttons";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { RichCard } from "@/features/leads/lead-detail-rich";

import { MeetingRow } from "./meeting-row";

/** How many meetings the card shows; "See All" opens the rest. */
export const MEETINGS_SHOWN = 3;

/** The meetings with this customer, the next ones first, and "Schedule Meeting". Nothing while they load. */
export function MeetingsCard({ list, subject, name, canSchedule, now }: { list: ReturnType<typeof useMeetings>; subject: CallSubject; name: string; canSchedule: boolean; now: Date }) {
  const page = list.data?.pages[0];
  if (!page) {
    return list.isError ? (
      <RichCard title="Meetings" symbol="calendar">
        <ListRow title="Try Again" subtitle="The meetings did not load." subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
      </RichCard>
    ) : null;
  }
  const meetings = meetingsForCard(page.meetings, now);
  const params = { kind: subject.kind, id: subject.id, name };
  return (
    <RichCard title="Meetings" symbol="calendar">
      {meetings.slice(0, MEETINGS_SHOWN).map(meeting => <MeetingRow key={meeting.id} meeting={meeting} now={now} plain />)}
      {meetings.length ? null : <Text variant="subhead" color="secondaryLabel">No meetings yet</Text>}
      {meetings.length > MEETINGS_SHOWN ? <TintedButton title="See All Meetings" size="inline" onPress={() => router.push({ pathname: "/meetings", params })} /> : null}
      {canSchedule ? <TintedButton title="Schedule Meeting" size="inline" onPress={() => router.push({ pathname: "/meeting-form", params })} /> : null}
    </RichCard>
  );
}
