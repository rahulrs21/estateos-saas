"use client";

import { useEffect } from "react";

/** The first thing the person does themselves ends it: the page must never move under their hands. */
const OWN_MOVES = ["wheel", "pointerdown", "touchstart", "keydown", "click"];

/**
 * Brings the section named in the address into view and keeps it there while the rest of the lead loads. The sections arrive
 * one by one: the browser looks before this one exists, and one that arrives later above it would push it away again.
 */
export function ScrollToSection() {
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    let shown = 0;
    const started = Date.now(), timer = setInterval(show, 150);
    function stop() { clearInterval(timer); for (const name of OWN_MOVES) removeEventListener(name, stop); }
    function show() {
      const section = document.getElementById(id), now = Date.now();
      if (section) { shown ||= now; section.scrollIntoView({ behavior: "instant" }); }
      if (shown ? now - shown > 5_000 : now - started > 20_000) stop();
    }
    for (const name of OWN_MOVES) addEventListener(name, stop, { passive: true });
    show();
    return stop;
  }, []);
  return null;
}
