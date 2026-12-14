import type { VoiceState } from "@estateos/shared/ai";
import type { CopilotCard } from "@estateos/shared/mobile";
import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { z } from "zod";

import { ApiError, type ApiClient } from "@/api/client";
import { readCopilotStream } from "@/api/copilot";
import { useSession } from "@/auth/session";

import { audioApi } from "./audio";
import { openPhoneAudio } from "./phone-audio";
import { createVoiceEngine, VoiceError, type SocketLike, type VoicePorts } from "./voice-engine";

const sttTokenSchema = z.object({ token: z.string().min(1), keyterms: z.array(z.string()).optional() });
const ttsTokenSchema = z.object({ token: z.string().min(1), voiceId: z.string().regex(/^[A-Za-z0-9]{8,64}$/) });

/**
 * Copilot voice mode for one company: the engine (voice-engine.ts) with the app's sign-in, the
 * web's own endpoints and the phone's audio. Leaving the app or the screen ends the session, so no
 * microphone, socket or timer outlives it. Audio levels are read through getLevel(), never state.
 */
export function useVoiceMode({ companyId, conversationId, onTurnSaved }: {
  companyId: string;
  conversationId: string | null;
  onTurnSaved: (conversationId: string) => void;
}) {
  const { api } = useSession();
  const [state, setState] = useState<VoiceState>("idle");
  const [caption, setCaption] = useState("");
  const [muted, setMuted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cards, setCards] = useState<CopilotCard[]>([]);

  // One engine per company and sign-in; the cleanup below ends the old one's session.
  const engine = useMemo(() => createVoiceEngine(
    { onState: setState, onCaption: setCaption, onNotice: setNotice, onCards: setCards, onMuted: setMuted },
    phonePorts(api, companyId),
  ), [api, companyId]);

  useEffect(() => {
    engine.setContext({ conversationId, onTurnSaved });
  }, [engine, conversationId, onTurnSaved]);

  // A company switch, leaving the screen or sending the app to the background ends the session.
  useEffect(() => () => engine.end(), [engine]);
  // Only once listening: Android's microphone permission prompt also sends the app to the background.
  const live = state !== "idle";
  useEffect(() => {
    if (!live) return;
    const subscription = AppState.addEventListener("change", next => {
      if (next === "background") engine.end("Voice mode ended when EstateOS left the screen. Tap the orb to start again.");
    });
    return () => subscription.remove();
  }, [engine, live]);

  return {
    state, caption, muted, notice, cards,
    getLevel: engine.getLevel,
    start: engine.start,
    tap: engine.tap,
    toggleMute: engine.toggleMute,
    end: engine.end,
  };
}

/** The engine's connections: the web's own endpoints with the member's sign-in, sockets, and the phone's audio. */
function phonePorts(api: ApiClient, companyId: string): VoicePorts {
  return {
    async sttToken() {
      const data = await api.request("/api/voice/deepgram-token", { method: "POST", schema: sttTokenSchema, organizationId: companyId });
      return { token: data.token, keyterms: data.keyterms ?? [] };
    },
    ttsToken: () => api.request("/api/voice/tts-token", { method: "POST", schema: ttsTokenSchema, organizationId: companyId }),
    async chat({ message, conversationId, signal, onEvent }) {
      const body = await api.stream("/api/ai/chat", { body: { message, mode: "voice", ...(conversationId ? { conversationId } : {}) }, organizationId: companyId, signal });
      const finished = await readCopilotStream(body, onEvent);
      if (!finished && !signal.aborted) throw new ApiError(0, "STREAM_CUT", "The answer was cut off. Try again.");
    },
    openSocket: (url, protocols) => new WebSocket(url, protocols) as unknown as SocketLike,
    async openAudio() {
      const audio = audioApi();
      if (!audio) throw new VoiceError("Voice mode needs the newest version of the app. Update it, then try again.");
      return openPhoneAudio(audio);
    },
    errorMessage: error => (error instanceof ApiError ? error.message : null),
    isQuotaError: error => error instanceof ApiError && error.code === "AI_QUOTA_EXCEEDED",
  };
}
