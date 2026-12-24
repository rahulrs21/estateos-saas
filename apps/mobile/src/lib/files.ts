import { MEDIA_LIMITS, whatsappMediaKind, type MediaKind } from "@estateos/shared/inbox";
import { Directory, File, Paths } from "expo-file-system";

import type { Photo } from "./photos";

/*
 * Files on the phone, through expo-file-system (part of Expo, so in every build): the system file
 * picker for attaching, and the phone's own viewer for opening what customers send. Received
 * files are downloaded into the app's cache, which the system may clear; nothing is kept elsewhere.
 */

/** What WhatsApp accepts from EstateOS, as the web's file dialog offers it (the server checks the content again). */
export const ATTACH_TYPES = {
  media: ["image/jpeg", "image/png", "video/mp4"],
  document: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
} as const;

export interface PickedFile {
  file: File;
  name: string;
  mimeType: string;
  size: number;
  kind: MediaKind;
}

export type PickOutcome = { ok: true; picked: PickedFile } | { ok: false; message: string } | null;

/** Opens the system picker; null when the member cancels, or why the file cannot go on WhatsApp. */
export async function pickAttachment(kind: keyof typeof ATTACH_TYPES): Promise<PickOutcome> {
  const result = await File.pickFileAsync({ mimeTypes: [...ATTACH_TYPES[kind]] });
  if (result.canceled) return null;
  const file = result.result;
  const mimeType = file.type || "application/octet-stream";
  const checked = whatsappMediaKind({ mimeType }, file.size);
  if (!checked.ok) return { ok: false, message: checked.message };
  return { ok: true, picked: { file, name: file.name, mimeType, size: file.size, kind: checked.kind } };
}

/** A photo just taken in the app, checked as a picked file is. */
export function attachPhoto({ file, name, mimeType, size }: Photo): PickOutcome {
  const checked = whatsappMediaKind({ mimeType }, size);
  return checked.ok ? { ok: true, picked: { file, name, mimeType, size, kind: checked.kind } } : { ok: false, message: checked.message };
}

export const kindLabel = (kind: MediaKind) => MEDIA_LIMITS[kind].label;

/** A cache file name that keeps the original's extension and never leaves the cache folder. */
export function cacheFileName(attachmentId: string, fileName: string) {
  const extension = /\.([A-Za-z0-9]{1,8})$/.exec(fileName)?.[1]?.toLowerCase();
  const id = attachmentId.replace(/[^A-Za-z0-9-]/g, "").slice(0, 64) || "file";
  return extension ? `${id}.${extension}` : id;
}

/**
 * Downloads a received file with the member's sign-in and opens it in the phone's viewer (or the
 * "Open with" choice on Android).
 */
export async function openReceivedFile(source: { uri: string; headers: Record<string, string> }, attachmentId: string, fileName: string, mimeType: string) {
  const folder = new Directory(Paths.cache, "inbox");
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  const file = await File.downloadFileAsync(source.uri, new File(folder, cacheFileName(attachmentId, fileName)), { headers: source.headers, idempotent: true });
  await File.preview(file, { title: fileName, mimeType });
}
