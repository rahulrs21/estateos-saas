"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";

// ExodeUI draws with WebGL and touches `document`, so it must never render on the server.
const ExodeUICanvas = dynamic(
  () => import("exodeui").then((m) => m.ExodeUICanvas),
  { ssr: false, loading: () => <div className="h-full w-full rounded-full bg-teal-500/10 animate-pulse" /> }
);

import type { VoiceState } from "./voice-state";

export type { VoiceState };

type Props = {
  state: VoiceState;
  /** Returns the current audio level, 0..1. Called every animation frame, so keep it cheap. */
  getLevel?: () => number;
  size?: number;
  stage?: "light" | "dark";
  /** EstateOS teal by default. Any hex colours work. */
  colors?: { primary: string; accent: string; highlight: string };
  src?: string;
};

const ESTATEOS_TEAL = { primary: "#0f766e", accent: "#2dd4bf", highlight: "#a7f3d0" };

/** Minimal shape of the engine object ExodeUI hands to onReady. */
type ExodeEngine = { setInputNumber: (name: string, value: number) => void };

export function VoiceOrb({
  state,
  getLevel,
  size = 220,
  stage = "dark",
  colors = ESTATEOS_TEAL,
  src = "/orbs/aurora.bexode",
}: Props) {
  const engineRef = useRef<ExodeEngine | null>(null);
  const getLevelRef = useRef(getLevel);
  // Updated after render (React does not allow writing refs during render).
  useEffect(() => {
    getLevelRef.current = getLevel;
  }, [getLevel]);

  // Push the level straight into the engine every frame instead of through React state,
  // so a 60 fps audio meter never re-renders the Copilot page.
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const tick = () => {
      const level = reduceMotion ? 0 : Math.min(1, Math.max(0, getLevelRef.current?.() ?? 0));
      engineRef.current?.setInputNumber("level", level);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Voice assistant is ${state === "idle" ? "ready" : state}`}
    >
      <ExodeUICanvas
        src={src}
        autoPlay
        fit="Contain"
        alignment="Center"
        enableSEO={false}
        onReady={(engine: unknown) => {
          engineRef.current = engine as ExodeEngine;
        }}
        inputs={{
          state,
          stage,
          primary: colors.primary,
          accent: colors.accent,
          highlight: colors.highlight,
        }}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
