import type { JoinedVideoCall } from "@estateos/shared/mobile";
import type { LeaveReason } from "@estateos/shared/video";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useJoinVideoCall, useRefreshVideo } from "@/api/video-calls";
import { useToast } from "@/components/ui/toast";
import { ask } from "@/lib/ask";

import { ActiveCall } from "./active-call";
import { IncomingCall } from "./incoming-call";
import { videoLibrary, type VideoLibrary } from "./native";
import { LEAVE_MESSAGES } from "./room-model";

interface VideoCallValue {
  /** The call the member is in. */
  activeId: string | null;
  /** The call being joined. */
  joiningId: string | null;
  /** Joins, or goes back to the call when already in it. Leaves the call before. Answers whether it worked. */
  join: (callId: string, media: { video: boolean }) => Promise<boolean>;
}

const VideoCallContext = createContext<VideoCallValue | null>(null);

interface Current { key: number; companyId: string; joined: JoinedVideoCall; video: boolean; library: VideoLibrary }

/** Said instead of joining when the installed app was built before video calls. */
export function explainUpdate() {
  ask("Update EstateOS to Join", "This version of the app cannot hold video calls. Install the newest one, or join from the EstateOS website.");
}

/**
 * The member's current call, above every screen, so it goes on while they open a lead or the inbox:
 * full screen, or a small bar. Also shows a colleague calling. Switching company or signing out leaves the call.
 */
export function VideoCallProvider({ companyId, children }: { companyId: string; children: ReactNode }) {
  const toast = useToast();
  const { mutateAsync } = useJoinVideoCall(companyId);
  const refresh = useRefreshVideo(companyId);
  const [current, setCurrent] = useState<Current | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [minimised, setMinimised] = useState(false);
  // Another company: the call is over for good, not waiting to be joined again on the way back.
  if (current && current.companyId !== companyId) setCurrent(null);
  const active = current?.companyId === companyId ? current : null;
  const activeId = active?.joined.call.id ?? null;

  const join = useCallback(async (callId: string, { video }: { video: boolean }) => {
    if (joiningId) return false;
    if (activeId === callId) { setMinimised(false); return true; }
    const library = videoLibrary();
    if (!library) { explainUpdate(); return false; }
    setJoiningId(callId);
    try {
      const joined = await mutateAsync(callId);
      setCurrent(before => ({ key: (before?.key ?? 0) + 1, companyId, joined, video, library }));
      setMinimised(false);
      return true;
    } catch (error) {
      ask("You did not join the call", error instanceof ApiError ? error.message : "Try again in a moment.");
      return false;
    } finally { setJoiningId(null); }
  }, [activeId, companyId, joiningId, mutateAsync]);

  function left(reason: LeaveReason) {
    setCurrent(null);
    refresh();
    const message = LEAVE_MESSAGES[reason];
    if (message) toast(message, reason === "ended" || reason === "elsewhere" ? "success" : "error");
  }

  const value = useMemo(() => ({ activeId, joiningId, join }), [activeId, joiningId, join]);
  const covered = active !== null && !minimised;
  return (
    <VideoCallContext.Provider value={value}>
      {/* Behind a full-screen call, screen readers do not wander into the page. */}
      <View style={styles.fill} importantForAccessibility={covered ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={covered}>{children}</View>
      {active ? (
        <ActiveCall
          key={active.key}
          companyId={companyId}
          joined={active.joined}
          video={active.video}
          library={active.library}
          minimised={minimised}
          onMinimise={setMinimised}
          onLeave={left}
        />
      ) : null}
      <IncomingCall companyId={companyId} activeId={activeId} joiningId={joiningId} join={join} />
    </VideoCallContext.Provider>
  );
}

export function useVideoCall(): VideoCallValue {
  const value = useContext(VideoCallContext);
  if (!value) throw new Error("useVideoCall must be used inside VideoCallProvider.");
  return value;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
