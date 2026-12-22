"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { communicationsSend, errorMessage } from "@/modules/communications/client";
import type { JoinedCall } from "../server/service";
import type { MediaChoice } from "./media";
import type { LeaveReason } from "./use-room";

/*
 * The member's current call lives above every page, so it continues while they
 * open a lead or the inbox. The video library is loaded with the first call only.
 */
const StaffCall = dynamic(() => import("./staff-call"), {ssr: false});

interface VideoCallContextValue {
  /** The call this tab is in. */
  activeId: string | null;
  joining: string | null;
  /** Increases whenever a call ends here, so lists can reload. */
  finished: number;
  join: (callId: string, organizationId: string, media: MediaChoice) => Promise<boolean>;
  restore: () => void;
}
const VideoCallContext = createContext<VideoCallContextValue | null>(null);

export function useVideoCall() {
  const value = useContext(VideoCallContext);
  if (!value) throw new Error("useVideoCall needs VideoCallProvider.");
  return value;
}

export function leaveMessage(reason: LeaveReason) {
  return {
    left: null, ended: "The call has ended.", removed: "The host removed you from the call.", elsewhere: "You joined this call in another window.",
    failed: "The call could not be reached. Check your internet connection and try again.", lost: "The connection was lost. Join again to continue.",
  }[reason];
}

export function VideoCallProvider({children}: {children: ReactNode}) {
  const [active, setActive] = useState<{joined: JoinedCall; media: MediaChoice; organizationId: string; key: string} | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const [minimised, setMinimised] = useState(false);
  const [finished, setFinished] = useState(0);

  const join = useCallback(async (callId: string, organizationId: string, media: MediaChoice) => {
    setJoining(callId);
    try {
      const joined = await communicationsSend<JoinedCall>(`/api/video/calls/${callId}/join`, organizationId, "POST", {}, "You could not join the call.");
      setMinimised(false);
      setActive({joined, media, organizationId, key: crypto.randomUUID()}); // a new key closes any earlier call first
      return true;
    } catch (error) { toast.error(errorMessage(error, "You could not join the call.")); return false; } finally { setJoining(null); }
  }, []);
  const leave = useCallback((reason: LeaveReason) => {
    setActive(null); setMinimised(false); setFinished(count => count + 1);
    const message = leaveMessage(reason);
    if (message) toast[reason === "ended" || reason === "elsewhere" ? "info" : "error"](message);
  }, []);
  const activeId = active?.joined.call.id ?? null;
  const value = useMemo(() => ({activeId, joining, finished, join, restore: () => setMinimised(false)}), [activeId, joining, finished, join]);

  return <VideoCallContext.Provider value={value}>
    {children}
    {active && <StaffCall key={active.key} joined={active.joined} media={active.media} organizationId={active.organizationId} minimised={minimised} onMinimise={setMinimised} onLeave={leave} />}
  </VideoCallContext.Provider>;
}
