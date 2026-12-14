/*
 * The app's motion constants (docs/mobile/DESIGN_GUIDE.md, "Motion principles"). Everything that
 * moves uses these, so the app feels like one thing.
 */

/** The default spring: settles quickly without wobbling. */
export const SPRING = { damping: 18, stiffness: 180 } as const;
/** A press: snappy in, a softer spring back. */
export const PRESS_IN = { damping: 20, stiffness: 400 } as const;
export const PRESS_OUT = { damping: 14, stiffness: 260 } as const;
/** How far a pressable shrinks. */
export const PRESS_SCALE = 0.97;
/** Default timings, ease out. */
export const DURATION = { fast: 200, base: 250, slow: 600 } as const;
/** Screen content enters one item after another, this far apart, for at most this many items. */
export const STAGGER_MS = 40;
export const STAGGER_MAX = 8;

export const staggerDelay = (index: number) => Math.min(Math.max(index, 0), STAGGER_MAX) * STAGGER_MS;
