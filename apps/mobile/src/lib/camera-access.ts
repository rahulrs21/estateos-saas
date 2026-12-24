import { Linking } from "react-native";

import { ask } from "./ask";

/** Said when the member taps Take Photo but the phone keeps the camera from EstateOS. */
export function explainCameraAccess(settings: boolean) {
  const message = "EstateOS needs the camera to take a photo.";
  if (!settings) { ask("Camera Is Off", `${message} Tap Take Photo again and choose Allow.`); return; }
  ask("Camera Is Off", `${message} Turn it on for EstateOS in your phone's Settings.`, [
    { text: "Not Now", style: "cancel" },
    { text: "Open Settings", onPress: () => { void Linking.openSettings(); } },
  ]);
}
