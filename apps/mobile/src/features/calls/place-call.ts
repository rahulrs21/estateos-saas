import type { CallSubject } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useEffect } from "react";
import { AppState, Linking } from "react-native";

import { ask } from "@/lib/ask";
import { callUrl } from "@/lib/contact";

/*
 * Calling from EstateOS opens the phone's own dialer. EstateOS cannot see or hear the call; it only
 * knows that the member left the app to make one. When they come back, "Log Call" opens with the
 * customer and the time filled in, and the member says how it went (or closes it).
 */

/** Less than this away from the app is a look at the dialer, not a call. */
export const SHORTEST_CALL_MS = 5_000;
/** After this long the member has moved on; asking about the call would only be in the way. */
export const LONGEST_CALL_MS = 4 * 60 * 60_000;

export interface PlacedCall { subject: CallSubject; name: string; phone: string; startedAt: number }

let placed: PlacedCall | null = null;
let left = false;

/** The call to ask about now that the app is in front again; it is asked about once. */
export function takePlacedCall(now: number): PlacedCall | null {
  const call = placed;
  if (!call || !left) return null;
  placed = null;
  left = false;
  const away = now - call.startedAt;
  return away >= SHORTEST_CALL_MS && away <= LONGEST_CALL_MS ? call : null;
}

/** The app went behind the dialer. */
export function noteAppLeft() {
  if (placed) left = true;
}

export function forgetPlacedCall() {
  placed = null;
  left = false;
}

/** What a call can be logged on. An archived lead takes no calls, so it is only dialled. */
export interface Callee { subject: CallSubject | null; name: string; phone: string | null | undefined; doNotCall?: boolean }

/** Opens the dialer, asking first when the customer is on the company's do-not-call list. */
export function placeCall({ subject, name, phone, doNotCall = false }: Callee) {
  const url = callUrl(phone);
  if (!url || !phone) return;
  const dial = () => {
    forgetPlacedCall();
    if (subject) placed = { subject, name, phone, startedAt: Date.now() };
    void Linking.openURL(url).catch(() => {
      forgetPlacedCall();
      ask("The call could not start", "This phone has no app for calls. Dial the number another way.");
    });
  };
  if (!doNotCall) { dial(); return; }
  ask("Do Not Call", `${name} is on your company's do-not-call list. Call only if they asked you to.`, [
    { text: "Cancel", style: "cancel" },
    { text: "Call Anyway", main: true, onPress: dial },
  ]);
}

/** Opens "Log Call" when the member comes back from a call they started in the app. Switching company forgets the call. */
export function useCallReturn(companyId: string) {
  useEffect(() => {
    const subscription = AppState.addEventListener("change", next => {
      // iOS is only "inactive" while it asks whether to call; the dialer itself puts the app in the background.
      if (next === "background") { noteAppLeft(); return; }
      if (next !== "active") return;
      const call = takePlacedCall(Date.now());
      if (!call) return;
      router.push({
        pathname: "/log-call",
        params: { kind: call.subject.kind, id: call.subject.id, name: call.name, phone: call.phone, startedAt: new Date(call.startedAt).toISOString() },
      });
    });
    return () => { subscription.remove(); forgetPlacedCall(); };
  }, [companyId]);
}
