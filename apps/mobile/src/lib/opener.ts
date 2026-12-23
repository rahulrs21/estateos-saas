/*
 * Which button opened a menu or popover. In Liquid Glass a menu grows out of its button, so it
 * needs the button's place on the screen. Buttons run their onPress through openingFrom (PressScale
 * does it for all of its uses); whatever opens during that call can ask who opened it.
 */

/** A native view that can say where it is. */
export interface Opener {
  measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
}

export interface Rect { x: number; y: number; width: number; height: number }

let opener: Opener | null = null;

/** Runs a button's press; only while it runs is the button the opener, so an old one is never used. */
export function openingFrom(button: Opener | null, press: () => void) {
  opener = button;
  try { press(); } finally { opener = null; }
}

/** The button being pressed right now, or null (a swipe, a long press, a button without PressScale). */
export const currentOpener = () => opener;

/** Where a button is, or null when it is gone or has no size. */
export function whereIs(button: Opener, then: (rect: Rect | null) => void) {
  button.measureInWindow((x, y, width, height) => then(width > 0 && height > 0 ? { x, y, width, height } : null));
}
