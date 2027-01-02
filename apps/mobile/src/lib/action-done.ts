import { useCallback, useEffect, useRef } from "react";

import { useToast } from "@/components/ui/toast";

import { successHold } from "./action-hold";

/*
 * What happens when an action has worked: the button that ran it says so ("Note added", with a check)
 * and only then does the screen move on. Screens call `finish(message, leave)`; the Action Button that
 * was working takes it from there. Without one (a menu, a row, a question) the message is a toast.
 */

/** Longer messages do not fit on a button: it says "Done", and the toast has the words. */
const LONGEST_ON_BUTTON = 30;

/** What the button shows, and what follows: `leave` once it has been seen, `lost` when the button went away before that. */
export interface Success { message: string; leave: () => void; lost: () => void }
type Play = (success: Success) => void;
/** The button working now; it stays for a moment after, for screens that hear of the result a step later. */
let working: { play: Play; until: number } | null = null;
const GRACE = 300;

export const startWorking = (play: Play) => { working = { play, until: Infinity }; };
export const stopWorking = (play: Play) => { if (working?.play === play) working = { play, until: Date.now() + GRACE }; };
export const leaveWorking = (play: Play) => { if (working?.play === play) working = null; };

/** The button showing its success: moving on without waiting for it. */
let showing: (() => void) | null = null;
export const setShowing = (now: (() => void) | null) => { showing = now; };
/** Closing the screen while the button says it worked: does now what was about to happen. False when nothing was. */
export function finishNow(): boolean {
  if (!showing) return false;
  showing();
  return true;
}

export function useFinish() {
  const toast = useToast();
  /** False once the screen is gone (swiped away meanwhile): it must not go back a second time. */
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  return useCallback((message: string, leave: () => void = () => undefined, { quiet = false }: {
    /** The screen says more itself once it has moved on, so no toast. */
    quiet?: boolean;
  } = {}) => {
    const stage = successHold() > 0 && working && Date.now() <= working.until ? working : null;
    const tell = () => { if (!quiet) toast(message); };
    if (!stage) { leave(); tell(); return; }
    const fits = message.length <= LONGEST_ON_BUTTON;
    stage.play({
      message: fits ? message : "Done",
      leave: () => { if (here.current) leave(); if (!fits) tell(); },
      lost: () => { if (here.current) leave(); tell(); },
    });
  }, [toast]);
}
