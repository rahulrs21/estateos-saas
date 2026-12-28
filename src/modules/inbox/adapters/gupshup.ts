import { timingSafeEqual } from "node:crypto";
import { GUPSHUP_WEBHOOK_KEY } from "../gupshup";
import { parseContacts, parseLocation, serializeDetails } from "../message-details";
import type { DeliveryStatus, MessageType } from "../model";
import { WebhookPayloadError, type ChannelAdapter, type NormalizedEvent, type WebhookRequest } from "./types";

/*
 * Gupshup's own webhook format (version 2; docs/CHANNEL_ADAPTERS.md#gupshup).
 * Gupshup documents no signature and no secret header for ordinary accounts, so a
 * request is accepted only at the channel's own address, which ends in a random
 * key only Gupshup and the company's administrators know. That is weaker than
 * Meta's signature: the body itself is not proven unchanged. The app name in the
 * body must also be the channel's (server/webhooks.ts checks it).
 */

const FUTURE_SKEW_MS = 5 * 60_000;
const STATUS: Record<string, DeliveryStatus> = {sent: "SENT", delivered: "DELIVERED", read: "READ", failed: "FAILED"};
const TYPES: Record<string, MessageType> = {text: "TEXT", image: "IMAGE", sticker: "IMAGE", file: "DOCUMENT", audio: "AUDIO", video: "VIDEO", location: "LOCATION", contact: "CONTACTS",
  button: "TEXT", quick_reply: "TEXT", button_reply: "TEXT", list_reply: "TEXT"};
const FILES = new Set(["image", "sticker", "file", "audio", "video"]);

const str = (value: unknown, max: number) => typeof value === "string" && value ? value.slice(0, max) : null;
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
/** Gupshup gives milliseconds for its own times and seconds for Meta's. */
function time(value: unknown, now: number) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const ms = number > 1e11 ? number : number * 1000;
  if (ms > now + FUTURE_SKEW_MS) throw new WebhookPayloadError("Event timestamp is in the future.");
  return new Date(ms).toISOString();
}

export const gupshupAdapter: ChannelAdapter = {
  provider: "GUPSHUP", channel: "WHATSAPP", label: "Gupshup WhatsApp",
  capabilities: {
    VALIDATE_CONNECTION: "SUPPORTED", RECEIVE_EVENTS: "SUPPORTED", NORMALIZE_MESSAGE: "SUPPORTED", SYNC_HISTORY: "UNSUPPORTED",
    SEND_MESSAGE: "SUPPORTED", DELIVERY_RECEIPTS: "SUPPORTED", RESOLVE_MESSAGE_ID: "SUPPORTED", HEALTH_CHECK: "PLANNED", DISCONNECT: "PLANNED",
  },
  signatureHeader: null,

  verifyWebhook(request: WebhookRequest, secret: string) {
    if (!GUPSHUP_WEBHOOK_KEY.test(secret)) return false;
    let key: string;
    try { key = new URL(request.url).pathname.split("/").at(-1) ?? ""; } catch { return false; }
    const expected = Buffer.from(secret), actual = Buffer.from(key);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  },

  /** Gupshup makes no subscription handshake. */
  handshake: () => null,

  parseWebhook(request: WebhookRequest) {
    let body: Record<string, unknown>;
    try { body = object(JSON.parse(request.rawBody)); } catch { throw new WebhookPayloadError("The body is not JSON."); }
    if (body.object === "whatsapp_business_account") throw new WebhookPayloadError("This is Gupshup's Meta format (version 3); the webhook must use the Gupshup format (version 2).");
    // Connection checks, opt-ins, template, account and billing events: answered, never applied.
    if (body.type !== "message" && body.type !== "message-event") return [];
    const accountId = str(body.app, 200);
    if (!accountId) throw new WebhookPayloadError("Missing app name.");
    const payload = object(body.payload), content = object(payload.payload);
    const events: NormalizedEvent[] = [];

    if (body.type === "message-event") {
      // gsId is the ID Gupshup answered with when the message was sent; before WhatsApp has it, id is that same ID.
      const id = str(payload.gsId, 200) ?? str(payload.id, 200), raw = str(payload.type, 40) ?? "";
      if (id) events.push({kind: "STATUS", accountId, externalMessageId: id, status: STATUS[raw] ?? "UNKNOWN", raw, timestamp: time(content.ts ?? body.timestamp, request.now),
        errorCode: content.code != null ? String(content.code).slice(0, 40) : null});
      return events;
    }

    const id = str(payload.id, 200), sender = object(payload.sender);
    const digits = (str(payload.source, 32) ?? str(sender.phone, 32) ?? "").replace(/\D/g, "");
    if (!id || !digits) return events;
    const rawType = str(payload.type, 30) ?? "unknown";
    const type = TYPES[rawType] ?? "UNKNOWN";
    let details: string | null = null;
    let text = type === "UNKNOWN" ? `[Unsupported WhatsApp message type: ${rawType}]`
      : FILES.has(rawType) ? str(content.caption, 8000)
      : str(content.text, 8000) ?? str(content.title, 8000);
    if (rawType === "location" || rawType === "contact") {
      const shared = rawType === "location" ? parseLocation(content) : parseContacts(content.contacts);
      text = shared?.text ?? (rawType === "location" ? "[Location]" : "[Contact]");
      details = serializeDetails(shared?.details);
    }
    // The file's address (kept a week by Gupshup) stands in for a media ID; it is fetched only from Gupshup's file host.
    const url = FILES.has(rawType) && typeof content.url === "string" && content.url.length <= 200 ? content.url : null;
    events.push({
      ...(details ? {details} : {}),
      kind: "MESSAGE", accountId, channel: "WHATSAPP", externalMessageId: id, threadId: `wa:+${digits}`, from: {phone: `+${digits}`, name: str(sender.name, 160)},
      to: null, subject: null, messageType: type, text, timestamp: time(body.timestamp, request.now),
      attachments: FILES.has(rawType) ? [{providerMediaId: url, mimeType: (str(content.contentType, 100) ?? "application/octet-stream").split(";")[0].trim(), fileName: str(content.name, 200), sizeBytes: null}] : [],
    });
    return events;
  },
};
