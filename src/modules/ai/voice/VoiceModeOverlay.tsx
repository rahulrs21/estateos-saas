"use client";

import type { ReactNode } from "react";
import { Mic, MicOff, X } from "lucide-react";
import { VoiceOrb, type VoiceState } from "./VoiceOrb";

const LABELS: Record<VoiceState, string> = {
  idle: "Tap the orb and start talking",
  listening: "Listening…",
  thinking: "Checking your CRM…",
  speaking: "Speaking…",
};

type Props = {
  state: VoiceState;
  getLevel: () => number;
  caption?: string;
  muted: boolean;
  onToggleMute: () => void;
  onEnd: () => void;
  onOrbTap?: () => void;
  /** Shown under the caption: an error notice or the answer's record cards. */
  children?: ReactNode;
};

export function VoiceModeOverlay({ state, getLevel, caption, muted, onToggleMute, onEnd, onOrbTap, children }: Props) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-between bg-[#0b1513]/95 px-6 py-10 backdrop-blur">
      <p className="text-xs uppercase tracking-widest text-teal-300/70">Voice mode · read-only CRM</p>

      <button
        type="button"
        onClick={onOrbTap}
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        aria-label={state === "speaking" ? "Stop speaking" : "Voice orb"}
      >
        <VoiceOrb state={state} getLevel={getLevel} size={240} stage="dark" />
      </button>

      <div className="flex w-full max-w-xl flex-col items-center gap-6">
        <p className="text-sm text-slate-400" aria-live="polite">{LABELS[state]}</p>
        <p className="min-h-[3.5rem] text-center text-base leading-relaxed text-slate-100 line-clamp-3">
          {caption}
        </p>
        {children}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-slate-100 hover:bg-white/15"
            aria-label={muted ? "Unmute microphone" : "Mute microphone"}
          >
            {muted ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
          <button
            type="button"
            onClick={onEnd}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/90 text-white hover:bg-red-500"
            aria-label="End voice mode"
          >
            <X size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
