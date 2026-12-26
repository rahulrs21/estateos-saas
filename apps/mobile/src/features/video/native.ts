import type * as LiveKitNative from "@livekit/react-native";
import type * as LiveKitClient from "livekit-client";
import { NativeModules } from "react-native";

/*
 * LiveKit's phone library, the same rooms as the website's (docs/VIDEO_CALLS.md#phone-app). Loaded with
 * the first call and only when the installed build includes it, so an older build keeps working and says
 * to update instead. Loading it also changes some of JavaScript's globals (streams, WebRTC).
 */

export interface VideoLibrary { client: typeof LiveKitClient; native: typeof LiveKitNative }

let cached: VideoLibrary | null | undefined;

/** Whether this build can hold a video call, without loading the library. */
export const canJoinVideo = () => Boolean(NativeModules.WebRTCModule && NativeModules.LivekitReactNativeModule);

export function videoLibrary(): VideoLibrary | null {
  if (cached === undefined) {
    cached = null;
    if (canJoinVideo()) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
        const native = require("@livekit/react-native") as typeof LiveKitNative;
        native.registerGlobals();
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- after the globals it needs
        cached = { client: require("livekit-client") as typeof LiveKitClient, native };
      } catch { /* stays null: this build cannot */ }
    }
  }
  return cached;
}
