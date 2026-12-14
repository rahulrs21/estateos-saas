import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** The iPhone's Reduce Transparency setting (always false on Android): glass turns solid when it is on. */
export function useReduceTransparency() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let current = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then(value => { if (current) setReduced(value); }, () => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setReduced);
    return () => { current = false; subscription.remove(); };
  }, []);
  return reduced;
}
