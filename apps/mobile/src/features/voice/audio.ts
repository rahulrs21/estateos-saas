import { TurboModuleRegistry } from "react-native";
import type * as AudioApi from "react-native-audio-api";

/*
 * The phone's audio library (react-native-audio-api), loaded only when the installed build includes
 * it, so an older development build keeps working and the voice check says to update instead.
 */

let cached: typeof AudioApi | null | undefined;

export function audioApi(): typeof AudioApi | null {
  if (cached === undefined) {
    try {
      // Checked first: in development, a module that fails while loading is reported as a crash even inside try/catch.
      if (!TurboModuleRegistry.get("AudioAPIModule")) throw new Error("not in this build");
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
      const module = require("react-native-audio-api") as typeof AudioApi;
      module.AudioManager.getDevicePreferredSampleRate();
      cached = module;
    } catch {
      cached = null;
    }
  }
  return cached;
}
