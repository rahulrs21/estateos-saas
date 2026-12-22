import type { StaticImageData } from "next/image";
import type { BackgroundProcessorWrapper, SwitchBackgroundProcessorOptions } from "@livekit/track-processors";
import lounge from "../assets/backgrounds/lounge.jpg";
import meetingRoom from "../assets/backgrounds/meeting-room.jpg";
import openOffice from "../assets/backgrounds/open-office.jpg";
import reception from "../assets/backgrounds/reception.jpg";

/** What is behind the person in their own camera picture. Worked out on their device, before anything is sent. */
export const BACKGROUNDS = [
  {id: "none", label: "None"},
  {id: "blur", label: "Blur"},
  {id: "meeting-room", label: "Meeting room", image: meetingRoom},
  {id: "reception", label: "Reception", image: reception},
  {id: "open-office", label: "Open office", image: openOffice},
  {id: "lounge", label: "Office lounge", image: lounge},
] as const satisfies readonly {id: string; label: string; image?: StaticImageData}[];
export type BackgroundId = (typeof BACKGROUNDS)[number]["id"];

const KEY = "estateos.video.background";
export function savedBackground(): BackgroundId {
  try { const saved = localStorage.getItem(KEY); return BACKGROUNDS.find(item => item.id === saved)?.id ?? "none"; } catch { return "none"; }
}
export function rememberBackground(id: BackgroundId) { try { localStorage.setItem(KEY, id); } catch { /* private browsing */ } }

export const BACKGROUND_PROBLEM = "The background could not be applied on this device.";
/** The background, not the camera, is what failed. */
export class BackgroundError extends Error { constructor(cause: unknown) { super(BACKGROUND_PROBLEM, {cause}); this.name = "BackgroundError"; } }

export function backgroundMode(id: Exclude<BackgroundId, "none">): SwitchBackgroundProcessorOptions {
  const found = BACKGROUNDS.find(item => item.id === id);
  return found && "image" in found ? {mode: "virtual-background", imagePath: found.image.src} : {mode: "background-blur", blurRadius: 12};
}

/** The library is loaded only when someone picks a background. All of its files come from EstateOS (scripts/copy-video-effects.mjs). */
export async function createBackground(id: Exclude<BackgroundId, "none">): Promise<BackgroundProcessorWrapper> {
  try {
    const {BackgroundProcessor, supportsBackgroundProcessors} = await import("@livekit/track-processors");
    if (!supportsBackgroundProcessors()) throw new Error("unsupported");
    return BackgroundProcessor({...backgroundMode(id), assetPaths: {tasksVisionFileSet: "/video-effects/wasm", modelAssetPath: "/video-effects/selfie_segmenter.tflite"}});
  } catch (error) { throw new BackgroundError(error); }
}
