"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { communicationsGet, communicationsSend, errorMessage } from "@/modules/communications/client";
import type { JoinedCall, VideoCallView } from "../server/service";
import type { StaffTools } from "./call-panels";
import { CallStage } from "./call-stage";
import type { MediaChoice } from "./media";
import type { LeaveReason, Person } from "./use-room";

const POLL_MS = 15_000;

/** A member's call: the stage plus what staff can do. The server decides again on every action. */
export default function StaffCall({joined, media, organizationId, minimised, onMinimise, onLeave}: {joined: JoinedCall; media: MediaChoice; organizationId: string; minimised: boolean; onMinimise: (minimised: boolean) => void; onLeave: (reason: LeaveReason) => void}) {
  const [call, setCall] = useState<VideoCallView>(joined.call);
  const [busy, setBusy] = useState<string | null>(null);
  const path = `/api/video/calls/${call.id}`;
  // The room is told when a guest arrives; the slow check covers a lost message.
  const reload = useCallback(() => { communicationsGet<VideoCallView>(path).then(setCall, () => undefined); }, [path]);
  useEffect(() => { const timer = setInterval(reload, POLL_MS); return () => clearInterval(timer); }, [reload]);

  const staff = useMemo<StaffTools>(() => {
    const act = async (key: string, url: string, body: unknown, fallback: string) => {
      setBusy(key);
      try { await communicationsSend(url, organizationId, "POST", body, fallback); reload(); return true; } catch (error) { toast.error(errorMessage(error, fallback)); reload(); return false; } finally { setBusy(null); }
    };
    return {
      call, organizationId, busy, setCall,
      decide: (guestId, decision) => void act(guestId, `${path}/guests/${guestId}`, {decision}, "The guest could not be answered."),
      moderate: (person: Person, action) => void act(person.identity, `${path}/moderate`, {identity: person.identity, action}, action === "MUTE" ? "They could not be muted." : "They could not be removed."),
      invite: membershipIds => act("invite", `${path}/invite`, {membershipIds}, "Your colleague could not be invited."),
      end: () => void act("end", `${path}/end`, {}, "The call could not be ended."),
    };
  }, [busy, call, organizationId, path, reload]);

  return <CallStage title={call.title} subtitle={call.kind === "TEAM" ? (call.isHost ? "You are the host" : `Hosted by ${call.host.name}`) : call.client ? `Client call with ${call.client.name}` : "Client call"} startedAt={call.startedAt}
    connection={joined.connection} media={media} onLeave={onLeave} onRefresh={reload} staff={staff} minimised={minimised} onMinimise={onMinimise} />;
}
