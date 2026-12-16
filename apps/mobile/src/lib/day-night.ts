/** Daytime runs from 06:00 to 17:59 on the phone's own clock; the rest is night. */
export const DAY_START_HOUR = 6;
export const NIGHT_START_HOUR = 18;

export type DayPart = "day" | "night";

export function dayPart(date: Date): DayPart {
  const hour = date.getHours();
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR ? "day" : "night";
}

/** A small seeded random generator (mulberry32), so decorative layouts are the same on every render. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
