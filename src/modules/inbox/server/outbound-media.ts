import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getFirebaseAdminStorageBucket } from "@/lib/firebase/admin";
import { asMember, asServer, sdk, type Context } from "@/modules/communications/server/data";
import { idSchema, parseInput } from "@/modules/communications/server/validation";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { attachmentFileName, isInlineType, sniffAttachment } from "../attachments";
import { MAX_MEDIA_BYTES, mediaCaption, outboundMediaPath, whatsappMediaKind, type MediaKind } from "../outbound-media";
import { getConversation } from "./conversations";
import { preparedTemplate } from "./outbound";
import { TEMPLATE_NAME } from "../outbound";
import { headerFileProblem } from "../whatsapp-templates";

/*
 * Phase 7G.2 (docs/WHATSAPP_MEDIA_PLAN.md): files sent with WhatsApp replies. A file comes from the member's computer
 * or is copied from a property's media the member may open; its content is checked (a renamed program is refused) and
 * held to Meta's limits before anything is drafted. It is stored privately with the reply, under the company's inbox
 * path, and goes through the same checks and approval as text; the approver sees the file itself.
 */

export type MediaInput = {source: "UPLOAD"; bytes: Uint8Array; fileName: string | null} | {source: "PROPERTY"; mediaId: string};

const inboxRoot = (organizationId: string) => `organizations/${canonicalUuid(organizationId)}/inbox/`;
/** A stored path EstateOS built for this company's inbox (never one from the browser). */
export const ownInboxPath = (organizationId: string, path: string | null | undefined): path is string => Boolean(path && path.startsWith(inboxRoot(organizationId)) && !path.includes(".."));

/** A property file the member may open (the inventory's rule, checked by the database), read from storage. */
async function propertyFile(context: Context, mediaId: string) {
  const id = parseInput(idSchema, mediaId);
  const media = (await asMember(context, "InboxPropertyMediaFile", (dc, options) => sdk.inboxPropertyMediaFile(dc, {organizationId: context.organizationId, id}, options))).media;
  const root = `organizations/${canonicalUuid(context.organizationId)}/`;
  if (!media || !media.storagePath.startsWith(root) || media.storagePath.includes("..")) throw new WorkspaceError("NOT_FOUND", 404, "This property file was not found, or you cannot open it.");
  if (Number(media.byteSize) > MAX_MEDIA_BYTES) throw new WorkspaceError("VALIDATION_ERROR", 400, "This file is larger than WhatsApp allows.");
  let bytes: Buffer;
  try { [bytes] = await getFirebaseAdminStorageBucket().file(media.storagePath).download(); }
  catch { throw new WorkspaceError("NOT_FOUND", 404, "This property file is missing from storage. Upload it to the property again."); }
  return {bytes: new Uint8Array(bytes), fileName: media.fileName, inventoryMediaId: canonicalUuid(media.id)};
}

/**
 * Drafts a WhatsApp reply carrying one file (the caption may be empty), or (Phase 7G.3) an approved template whose photo,
 * video or document header is that file; the reply's text is then the template's, filled in. Returns the reply's ID; the
 * caller then checks, submits and sends it like any reply. Nothing is stored when a check fails.
 */
export async function createMediaReply(context: Context, rawConversationId: string, input: MediaInput, rawCaption: unknown,
  template: {name: string; language: string; values: Record<string, unknown>} | null = null) {
  const conversation = await getConversation(context, rawConversationId);
  if (conversation.channel !== "WHATSAPP" || conversation.simulated || !conversation.channelConnectionId) {
    throw new WorkspaceError("VALIDATION_ERROR", 400, "Files can be sent only in real WhatsApp conversations.");
  }
  if (conversation.channelConnection?.provider === "GUPSHUP") throw new WorkspaceError("VALIDATION_ERROR", 400, "Files cannot be sent through Gupshup yet. Send a text or an approved text template.");
  const caption = mediaCaption(rawCaption);
  if (!caption.ok) throw new WorkspaceError("VALIDATION_ERROR", 400, caption.message);
  const prepared = template ? await preparedTemplate(context.organizationId, conversation.channelConnectionId, template) : null;
  const templateName = template ? `${template.name}:${template.language}` : null;
  if (templateName && !TEMPLATE_NAME.test(templateName)) throw new WorkspaceError("VALIDATION_ERROR", 400, "Give a valid template name and language.");
  if (prepared && !prepared.template.headerMedia) throw new WorkspaceError("VALIDATION_ERROR", 400, "This template has no photo, video or document header. Send it without a file.");
  const file = input.source === "UPLOAD" ? {bytes: input.bytes, fileName: input.fileName, inventoryMediaId: null} : await propertyFile(context, input.mediaId);
  const type = sniffAttachment(file.bytes, file.fileName ?? "");
  const kind = whatsappMediaKind(type, file.bytes.byteLength);
  if (!kind.ok || !type) throw new WorkspaceError("VALIDATION_ERROR", 400, kind.ok ? "This file can't be sent on WhatsApp." : kind.message);
  const headerProblem = prepared ? headerFileProblem(prepared.template, type.mimeType) : null;
  if (headerProblem) throw new WorkspaceError("VALIDATION_ERROR", 400, headerProblem);
  const replyId = randomUUID();
  const organizationId = canonicalUuid(context.organizationId);
  const storagePath = outboundMediaPath(organizationId, replyId, type.extension);
  const fileName = attachmentFileName(file.fileName, type);
  const stored = getFirebaseAdminStorageBucket().file(storagePath);
  await stored.save(Buffer.from(file.bytes), {resumable: false, metadata: {contentType: type.mimeType, cacheControl: "private, no-store", metadata: {estateosOutboundReplyId: replyId}}});
  try {
    await asMember(context, "CreateInboxMediaReplyDraft", (dc, options) => sdk.createInboxMediaReplyDraft(dc, {organizationId: context.organizationId, id: replyId, conversationId: conversation.id,
      caption: prepared ? prepared.rendered : caption.caption, attachmentPath: storagePath,
      templateName, templateParamsJson: prepared && Object.keys(prepared.values).length ? JSON.stringify(prepared.values).slice(0, 4000) : null, attachmentFileName: fileName, attachmentMimeType: type.mimeType, attachmentSizeBytes: file.bytes.byteLength,
      attachmentKind: kind.kind, attachmentSource: input.source, attachmentInventoryMediaId: file.inventoryMediaId}, options));
  } catch (error) {
    await stored.delete({ignoreNotFound: true}).catch(() => undefined);
    throw error;
  }
  console.info(JSON.stringify({event: "inbox.reply.media_attached", replyId, kind: kind.kind, source: input.source, bytes: file.bytes.byteLength, template: Boolean(prepared)}));
  return {id: replyId, kind: kind.kind as MediaKind};
}

/** The reply's stored file, for the server to send (the path is checked to be this company's inbox file). */
export async function readOutboundFile(organizationId: string, path: string | null | undefined) {
  if (!ownInboxPath(organizationId, path)) throw new WorkspaceError("INBOX_REPLY_CHANGED", 409, "This reply's file is not available. Delete the reply and attach the file again.");
  try { const [bytes] = await getFirebaseAdminStorageBucket().file(path).download(); return new Uint8Array(bytes); }
  catch { throw new WorkspaceError("INBOX_REPLY_CHANGED", 409, "This reply's file is missing from storage. Delete the reply and attach the file again."); }
}

/** Removes a reply's file that was never sent (a sent file stays: it is in the thread). */
export async function deleteOutboundFile(organizationId: string, path: string | null | undefined) {
  if (!ownInboxPath(organizationId, path)) return;
  await getFirebaseAdminStorageBucket().file(path).delete({ignoreNotFound: true}).catch(error => {
    console.warn(JSON.stringify({event: "inbox.reply.media_delete_failed", name: error instanceof Error ? error.name : typeof error}));
  });
}

/** The file of a reply on a conversation the member may see, for the reply's preview (the approver sees what will be sent). */
export async function replyMediaFile(context: Context, rawConversationId: string, rawReplyId: string) {
  const conversation = await getConversation(context, rawConversationId);
  const replyId = parseInput(idSchema, rawReplyId);
  const job = (await asServer("InboxReplyFacts", dc => sdk.inboxReplyFacts(dc, {organizationId: context.organizationId, id: replyId}))).job;
  if (!job || canonicalUuid(job.conversationId) !== conversation.id || !job.attachmentPath || !job.attachmentMimeType) throw new WorkspaceError("NOT_FOUND", 404, "This reply has no file.");
  const bytes = await readOutboundFile(context.organizationId, job.attachmentPath);
  return {bytes, fileName: job.attachmentFileName ?? "attachment", mimeType: job.attachmentMimeType, inline: isInlineType(job.attachmentMimeType)};
}

const searchSchema = z.strictObject({q: z.string().trim().max(80).optional()});
const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, character => `\\${character}`)}%`;

/**
 * Property files the member may attach: the linked lead's shortlisted properties first, then a search by reference,
 * community or unit. Each file says whether WhatsApp accepts it, and why not.
 */
export async function propertyMediaOptions(context: Context, rawConversationId: string, query: Record<string, string>) {
  const conversation = await getConversation(context, rawConversationId);
  const search = parseInput(searchSchema, query).q ?? "";
  const data = await asMember(context, "InboxPropertyMedia", (dc, options) => sdk.inboxPropertyMedia(dc, {organizationId: context.organizationId,
    hasLead: Boolean(conversation.leadId), leadId: conversation.leadId, hasSearch: search.length >= 2, ...(search.length >= 2 ? {search: likePattern(search)} : {})}, options));
  const role = data.me?.role ?? context.membership.role;
  type Row = NonNullable<typeof data.shortlisted>[number];
  const shape = (row: Row, shortlisted: boolean) => ({
    id: canonicalUuid(row.id), reference: row.propertyReference, shortlisted,
    label: [row.unitNumber ? `Unit ${row.unitNumber}` : null, row.building?.name ?? null, row.project?.projectName ?? null, row.community ?? null].filter(Boolean).join(" · "),
    media: row.media.map(item => {
      const size = Number(item.byteSize);
      const check = whatsappMediaKind({mimeType: item.contentType}, size);
      return {id: canonicalUuid(item.id), fileName: item.fileName, contentType: item.contentType, sizeBytes: size, mediaKind: item.mediaKind,
        sendable: check.ok, reason: check.ok ? null : check.message, kind: check.ok ? check.kind : null};
    }),
  });
  const shortlisted = (data.shortlisted ?? []).map(row => shape(row, true));
  const seen = new Set(shortlisted.map(row => row.id));
  const found = (data.found ?? []).map(row => shape(row, false)).filter(row => !seen.has(row.id));
  return {
    properties: [...shortlisted, ...found], searched: search.length >= 2,
    note: role === "OWNER" || role === "ADMIN" ? null : role === "AGENT" ? "You can attach files of properties assigned to you." : "Property files can be attached by owners, administrators and the property's assigned agent.",
  };
}
export type PropertyMediaView = Awaited<ReturnType<typeof propertyMediaOptions>>;
