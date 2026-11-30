import type { AttachmentType } from "./attachments";

/*
 * Phase 7G.2 (docs/WHATSAPP_MEDIA_PLAN.md): which files a WhatsApp reply may carry. The type is the one EstateOS's
 * content check proved (sniffAttachment), never the file name or the browser's claim. Meta's limits are checked
 * before anything is drafted: photos JPEG or PNG up to 5 MB, video MP4 up to 16 MB, documents (PDF, Word, Excel,
 * PowerPoint) up to 25 MB (EstateOS's own cap; Meta allows 100 MB). One file per message, with an optional caption.
 */

export const MEDIA_KINDS = ["IMAGE", "VIDEO", "DOCUMENT"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
export const MAX_CAPTION_CHARS = 1024;
export const MEDIA_LIMITS: Record<MediaKind, {bytes: number; label: string; formats: string}> = {
  IMAGE: {bytes: 5 * 1024 * 1024, label: "Photo", formats: "JPEG or PNG"},
  VIDEO: {bytes: 16 * 1024 * 1024, label: "Video", formats: "MP4"},
  DOCUMENT: {bytes: 25 * 1024 * 1024, label: "Document", formats: "PDF, Word, Excel or PowerPoint"},
};
/** The largest file any kind allows: uploads are refused past this before they are read to the end. */
export const MAX_MEDIA_BYTES = MEDIA_LIMITS.DOCUMENT.bytes;
/** What the file picker offers (the server checks the content again). */
export const MEDIA_ACCEPT = ".jpg,.jpeg,.png,.mp4,.pdf,.doc,.docx,.xls,.xlsx,.pptx";

const KIND_OF: Record<string, MediaKind> = {
  "image/jpeg": "IMAGE", "image/png": "IMAGE", "video/mp4": "VIDEO", "application/pdf": "DOCUMENT",
  "application/msword": "DOCUMENT", "application/vnd.ms-excel": "DOCUMENT",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCUMENT",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "DOCUMENT",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "DOCUMENT",
};

const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

/**
 * The WhatsApp kind for a checked file, or why it cannot be sent. Null type means the content check refused it
 * (for example a program renamed as a PDF).
 */
export function whatsappMediaKind(type: Pick<AttachmentType, "mimeType"> | null, sizeBytes: number): {ok: true; kind: MediaKind} | {ok: false; message: string} {
  if (!type) return {ok: false, message: "This file is not a photo, video or document EstateOS can send. Send JPEG or PNG photos, MP4 videos, or PDF, Word, Excel or PowerPoint documents."};
  const kind = KIND_OF[type.mimeType];
  if (!kind) {
    if (type.mimeType === "image/webp" || type.mimeType === "image/gif") return {ok: false, message: "WhatsApp accepts photos as JPEG or PNG only. Save the photo as JPEG or PNG and attach it again."};
    if (type.mimeType.startsWith("audio/")) return {ok: false, message: "Audio files can't be sent from EstateOS yet. Send it as a video or a document instead."};
    return {ok: false, message: "This type of file can't be sent on WhatsApp."};
  }
  if (sizeBytes <= 0) return {ok: false, message: "The file is empty."};
  const limit = MEDIA_LIMITS[kind];
  if (sizeBytes > limit.bytes) return {ok: false, message: `${limit.label}s can be at most ${megabytes(limit.bytes)} on WhatsApp. This one is ${(sizeBytes / 1024 / 1024).toFixed(1)} MB.`};
  return {ok: true, kind};
}

/** The caption, trimmed; refused when it is longer than WhatsApp allows. */
export function mediaCaption(value: unknown): {ok: true; caption: string} | {ok: false; message: string} {
  const caption = typeof value === "string" ? value.trim() : "";
  if (caption.length > MAX_CAPTION_CHARS) return {ok: false, message: `Keep the caption under ${MAX_CAPTION_CHARS.toLocaleString("en")} characters.`};
  return {ok: true, caption};
}

/** The conversation list's preview line for a file reply (its caption when it has one). */
export function mediaPreviewText(kind: MediaKind, fileName: string, caption: string) {
  const label = kind === "DOCUMENT" ? `Document: ${fileName}` : MEDIA_LIMITS[kind].label;
  return caption ? `${label} · ${caption}` : label;
}

/** Private bucket path for a reply's file, built from IDs only (inside the inbox root the attachment route allows). */
export const outboundMediaPath = (organizationId: string, replyId: string, extension: string) => `organizations/${organizationId}/inbox/outbound/${replyId}.${extension}`;

/** The upload's display name from a header (percent-encoded by the browser); never used as a path. */
export function decodeFileNameHeader(value: string | null) {
  if (!value) return null;
  try { return decodeURIComponent(value).slice(0, 200); } catch { return null; }
}
