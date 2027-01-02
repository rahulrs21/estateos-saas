import { requireOptionalNativeModule } from "expo";
import { File } from "expo-file-system";
import type * as ImageManipulatorModule from "expo-image-manipulator";
import type * as ImagePickerModule from "expo-image-picker";

import { forgetCacheCopy } from "./private-files";

/*
 * Photos taken in the app or chosen from the phone, for WhatsApp chats and properties. Every photo
 * is written again as a JPEG of a sensible size before it leaves the phone: phones take pictures
 * of 10 MB and more (and iPhones in a format browsers cannot show), and the new file no longer
 * carries where the photo was taken.
 */

/** Sharp on a large screen, and about 1 MB: well inside WhatsApp's 5 MB and the server's 20 MB. */
export const LONGEST_SIDE = 2560;
const QUALITY = 0.8;
/** How many photos can be added at once. */
export const PHOTOS_AT_ONCE = 10;

export interface Photo { file: File; name: string; mimeType: "image/jpeg"; size: number }

export type PhotosOutcome =
  | { status: "ok"; photos: Photo[] }
  | { status: "cancelled" }
  /** `settings`: the phone no longer asks, so only its Settings can turn the camera on. */
  | { status: "denied"; settings: boolean };

type Asset = Pick<ImagePickerModule.ImagePickerAsset, "uri" | "width" | "height">;

let cached: { picker: typeof ImagePickerModule; manipulator: typeof ImageManipulatorModule } | null | undefined;

/** The photo libraries, only when the installed build includes them (an older development build does not). */
function modules() {
  if (cached === undefined) {
    try {
      cached = requireOptionalNativeModule("ExponentImagePicker") && requireOptionalNativeModule("ExpoImageManipulator")
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native modules exist
        ? { picker: require("expo-image-picker") as typeof ImagePickerModule, manipulator: require("expo-image-manipulator") as typeof ImageManipulatorModule }
        : null;
    } catch {
      cached = null;
    }
  }
  return cached;
}

export const photosAvailable = () => modules() !== null;

/** The size to write: the longest side at most LONGEST_SIDE, never larger than the photo; null keeps it. */
export function targetSize({ width, height }: { width: number; height: number }) {
  if (Math.max(width, height) <= LONGEST_SIDE) return null;
  return width >= height ? { width: LONGEST_SIDE, height: null } : { width: null, height: LONGEST_SIDE };
}

const DUBAI = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** "photo-20261224-094103.jpg", in Dubai time; "-2" and on for the others chosen together. */
export function photoName(now: Date, index = 0) {
  const part = Object.fromEntries(DUBAI.formatToParts(now).map(({ type, value }) => [type, value]));
  return `photo-${part.year}${part.month}${part.day}-${part.hour}${part.minute}${part.second}${index ? `-${index + 1}` : ""}.jpg`;
}

async function prepare(manipulator: typeof ImageManipulatorModule, asset: Asset, name: string): Promise<Photo> {
  const context = manipulator.ImageManipulator.manipulate(asset.uri);
  const size = targetSize(asset);
  if (size) context.resize(size);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: manipulator.SaveFormat.JPEG, compress: QUALITY });
  const file = new File(saved.uri);
  return { file, name, mimeType: "image/jpeg", size: file.size };
}

async function prepareAll(assets: readonly Asset[]): Promise<PhotosOutcome> {
  const loaded = modules();
  if (!loaded || !assets.length) return { status: "cancelled" };
  const now = new Date();
  const photos: Photo[] = [];
  // One at a time: several full-size photos in memory at once can close the app on a small phone.
  for (const [index, asset] of assets.entries()) {
    photos.push(await prepare(loaded.manipulator, asset, photoName(now, index)));
    // The full-size copy the camera or the picker made, which still says where it was taken.
    forgetCacheCopy(asset.uri);
  }
  return { status: "ok", photos };
}

/** Opens the camera, asking for it the first time. Rejects when the photo cannot be read. */
export async function takePhoto(): Promise<PhotosOutcome> {
  const loaded = modules();
  if (!loaded) return { status: "cancelled" };
  const permission = await loaded.picker.requestCameraPermissionsAsync();
  if (!permission.granted) return { status: "denied", settings: !permission.canAskAgain };
  const result = await loaded.picker.launchCameraAsync({ mediaTypes: ["images"], quality: 1, exif: false });
  return result.canceled ? { status: "cancelled" } : prepareAll(result.assets);
}

/** Opens the phone's own photo picker; the app sees only the photos chosen. */
export async function choosePhotos(limit = PHOTOS_AT_ONCE): Promise<PhotosOutcome> {
  const loaded = modules();
  if (!loaded) return { status: "cancelled" };
  const result = await loaded.picker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: limit > 1, selectionLimit: limit, orderedSelection: true, quality: 1, exif: false });
  // Older Android versions ignore the limit.
  return result.canceled ? { status: "cancelled" } : prepareAll(result.assets.slice(0, limit));
}
