"use client";

import { useEffect, useState } from "react";
import type { RecordCard } from "../tools/cards";
import { createVoiceEngine } from "./voice-engine";
import type { VoiceState } from "./VoiceOrb";

/**
 * React wrapper around the voice engine. Audio levels are read by the orb on
 * every frame through getLevel(), never through React state.
 */
export function useVoiceSession({organizationId, conversationId, onTurnSaved}: {
  organizationId: string;
  conversationId: string | null;
  onTurnSaved: (conversationId: string) => void;
}) {
  const [state, setState] = useState<VoiceState>("idle");
  const [caption, setCaption] = useState("");
  const [muted, setMuted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cards, setCards] = useState<RecordCard[]>([]);
  const [engine] = useState(() => createVoiceEngine({onState: setState, onCaption: setCaption, onNotice: setNotice, onCards: setCards, onMuted: setMuted}));

  useEffect(() => { engine.setContext({organizationId, conversationId, onTurnSaved}); }, [engine, organizationId, conversationId, onTurnSaved]);
  // Leaving the page ends the session: no microphone, socket or timer outlives it.
  useEffect(() => () => engine.end(), [engine]);

  return {
    state, caption, muted, notice, cards,
    getLevel: engine.getLevel,
    start: engine.start,
    tap: engine.tap,
    interrupt: engine.interrupt,
    toggleMute: engine.toggleMute,
    end: engine.end,
  };
}
