import { Easing } from "react-native-reanimated";

/*
 * The app's motion constants, from Emil Kowalski's animate-expo standard (installed as the
 * `animate-expo` skill; summarised in docs/mobile/DESIGN_GUIDE.md). Everything that moves uses these.
 *
 * Frequency decides first: tab switches and screens opened all day do not animate; press feedback
 * is near-imperceptible; sheets, menus and toasts get a standard animation; delight is for rare
 * moments (the welcome screen). Nothing animates without a purpose.
 */

/** Strong ease-out for anything entering, leaving or responding. Never ease-in on UI. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** Something moving across the screen (an indicator, ambient light). */
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
/** The iOS sheet curve. */
export const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);

export const DURATION = {
  /** Press feedback. */
  press: 120,
  /** Toggles, chips, small state changes. */
  small: 180,
  /** An indicator sliding to the chosen option. */
  indicator: 250,
  /** Entering (exit is about 20% faster). */
  enter: 250,
  exit: 200,
} as const;

/** Settling after a finger lets go (with the gesture's velocity), and a plain settle. */
export const SNAP_BACK = { duration: 400, dampingRatio: 0.8 } as const;
export const SETTLE = { duration: 400, dampingRatio: 1 } as const;

/** How far a pressable shrinks while pressed. */
export const PRESS_SCALE = 0.97;

/** Entrances on rare screens: one item after another, this far apart, for at most this many. */
export const STAGGER_MS = 50;
export const STAGGER_MAX = 8;
export const staggerDelay = (index: number) => Math.min(Math.max(index, 0), STAGGER_MAX) * STAGGER_MS;
