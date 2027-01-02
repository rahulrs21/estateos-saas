import { MAX_DOCUMENT_BYTES } from "@estateos/shared/deals";
import { Directory, File, Paths } from "expo-file-system";

import { cacheFileName } from "./files";

/*
 * Files that may hold a passport or a contract. What the member opens is downloaded into one
 * folder of the app's own cache, which is emptied before the next file, when they leave the page
 * and when they sign out. What they add leaves no copy behind once it is sent.
 */

const folder = () => new Directory(Paths.cache, "private");
/** Where a picked PDF is read from on Android, until it is sent. */
const picked = () => new Directory(Paths.cache, "picked");

/** Empties both folders; never fails, because nobody can act on it. */
export function clearPrivateFiles() {
  for (const directory of [folder(), picked()]) {
    try {
      if (directory.exists) directory.delete();
    } catch { /* the system clears the cache itself */ }
  }
}

/** Downloads one file with the member's sign-in and returns where it is. */
export async function downloadPrivateFile(source: { uri: string; headers: Record<string, string> }, id: string, name: string): Promise<string> {
  clearPrivateFiles();
  const target = folder();
  target.create({ intermediates: true, idempotent: true });
  return (await File.downloadFileAsync(source.uri, new File(target, cacheFileName(id, name)), { headers: source.headers, idempotent: true })).uri;
}

/** Hands a downloaded file to the phone's viewer (or "Open with" on Android). */
export const openWithPhone = (uri: string, name: string, mimeType: string) => File.preview(new File(uri), { title: name, mimeType });

/** Deletes a copy the camera or a picker left in the app's cache. The member's own file is never touched. */
export function forgetCacheCopy(uri: string) {
  try {
    if (uri.startsWith(Paths.cache.uri)) new File(uri).delete();
  } catch { /* already gone */ }
}

export interface Paper { file: Pick<File, "uri" | "arrayBuffer">; name: string; mimeType: string; size: number }
export type PdfOutcome = { status: "ok"; paper: Paper } | { status: "cancelled" } | { status: "refused"; message: string };

/**
 * Android hands over an address without the name ("msf:1000481574"), and only tells the name to a
 * copy. So the file is copied into the app's cache and read from there; `forgetCacheCopy` deletes it.
 */
async function named(file: File): Promise<{ file: File; name: string }> {
  if (!file.uri.startsWith("content:")) return { file, name: file.name };
  clearPrivateFiles();
  const directory = picked();
  directory.create({ intermediates: true, idempotent: true });
  await file.copy(directory);
  const copy = directory.list().find(entry => entry instanceof File);
  return copy ? { file: copy, name: copy.name } : { file, name: "document.pdf" };
}

/** Opens the phone's file picker for a PDF; the server checks the content again. */
export async function pickPdf(): Promise<PdfOutcome> {
  const result = await File.pickFileAsync({ mimeTypes: ["application/pdf"] });
  if (result.canceled) return { status: "cancelled" };
  const chosen = result.result;
  if (chosen.type !== "application/pdf" && !/\.pdf$/i.test(chosen.name)) return { status: "refused", message: "Choose a PDF file." };
  if (!chosen.size) return { status: "refused", message: "This file is empty." };
  if (chosen.size > MAX_DOCUMENT_BYTES) return { status: "refused", message: "Files must be 20 MB or smaller." };
  const { file, name } = await named(chosen);
  return { status: "ok", paper: { file, name, mimeType: "application/pdf", size: chosen.size } };
}
