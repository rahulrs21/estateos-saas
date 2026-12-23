import { usePreventRemove } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

/**
 * Asks before a form with unsaved work closes (back, swipe, close button).
 *
 * `guarding`: whether closing would ask now; the sheet's swipe is turned off while it is, because a
 * swipe closes the native sheet before the question can stop it. `leave`: call it once the work is
 * saved, right before navigating away.
 *
 * Both ways out stop guarding in the same handler that lifts the router's block. The router warns
 * ("preventRemove is still true") when only the block is lifted, and would leave the screen
 * unprotected if it stayed open.
 */
export function useDiscardGuard(dirty: boolean, question: { title: string; message: string }) {
  const [leaving, setLeaving] = useState(false);
  const guarding = dirty && !leaving;
  const release = usePreventRemove(guarding, ({ repeat }) => {
    Alert.alert(question.title, question.message, [
      { text: "Keep Editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => { setLeaving(true); repeat(); } },
    ]);
  });
  const leave = () => {
    setLeaving(true);
    // Nothing is blocked when nothing is unsaved.
    if (guarding) release();
  };
  return { guarding, leave };
}
