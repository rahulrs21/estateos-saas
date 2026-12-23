import { Alert, Platform } from "react-native";

import { glassShown } from "@/theme/glass";

/*
 * Questions that stop the page: signing out, leaving unsaved work, deleting for good. The phone's
 * own alert, or in Liquid Glass on Android a glass dialog (components/ui/glass-dialog, shown once at
 * the app's root). iPhone keeps its own alert, which iOS draws in its own glass.
 */

/** An answer that needs a slide, not a tap: only for what cannot be undone. */
export interface SlideAnswer {
  /** "Slide to Delete" */
  label: string;
  pending: string;
  done: string;
  /** What to read when it failed and can be tried again. */
  failed: string;
  /** The work itself: the slide waits for it. */
  run: () => Promise<unknown>;
}

export interface Answer {
  text: string;
  /** "cancel": the way out. "destructive": loses something the member did not set out to lose. */
  style?: "cancel" | "destructive";
  /** What the member asked for ("Sign Out" after Sign Out): the main button in the dialog. */
  main?: boolean;
  onPress?: () => void;
  slide?: SlideAnswer;
}

export interface Question { title: string; message?: string; answers: readonly Answer[] }

let present: ((question: Question) => void) | null = null;

/** The dialog at the root registers itself here. */
export function registerDialog(show: (question: Question) => void): () => void {
  present = show;
  return () => { if (present === show) present = null; };
}

/** Asks with the way out first and the main answer last. Without answers it only informs. */
export function ask(title: string, message?: string, answers?: readonly Answer[]) {
  if (present && Platform.OS === "android" && glassShown()) {
    present({ title, message, answers: answers ?? [{ text: "OK", main: true }] });
    return;
  }
  if (!answers) { Alert.alert(title, message); return; }
  Alert.alert(title, message, answers.map(({ text, style, main, onPress }) => ({ text, style: style ?? (main ? "destructive" : undefined), onPress })));
}
