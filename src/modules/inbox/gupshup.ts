import type { MetaTemplate, WhatsAppTemplate } from "./whatsapp-templates";
import { normalizeTemplate } from "./whatsapp-templates";

/*
 * Gupshup, a second WhatsApp provider beside Meta (docs/INTEGRATIONS_PLAN.md#8e-gupshup-whatsapp). Pure rules, unit-tested:
 * what a company enters, where its files may be fetched from, and how its templates map to the ones EstateOS shows.
 * An ordinary (self-serve) Gupshup account is used: its app's API key, app ID, app name and WhatsApp number.
 */

/** The app's name in Gupshup: letters, digits, _ and - (it is how Gupshup names the app in every webhook). */
export const GUPSHUP_APP_NAME = /^[A-Za-z0-9_-]{3,60}$/;
export const GUPSHUP_APP_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** An app API key: one line, no spaces, of a plausible length (it is never logged or returned). */
export const GUPSHUP_API_KEY = /^[A-Za-z0-9._-]{16,2048}$/;
/** The random part of a channel's webhook address: 32 bytes, base64url. Gupshup signs nothing, so this is the proof. */
export const GUPSHUP_WEBHOOK_KEY = /^[A-Za-z0-9_-]{43}$/;

const MEDIA_HOST = "filemanager.gupshup.io";
/** The longest address the attachment row can hold. */
const MAX_MEDIA_URL = 200;

/** Whether a customer's file may be fetched from this address: Gupshup's own https file host only (or the local test server). */
export function gupshupMediaUrlAllowed(value: string | null | undefined, testOrigin: string | null = null) {
  if (!value || value.length > MAX_MEDIA_URL) return false;
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.username || url.password) return false;
  if (testOrigin && url.origin === testOrigin) return true;
  return url.protocol === "https:" && (url.port === "" || url.port === "443") && url.hostname === MEDIA_HOST;
}

/** One template as Gupshup lists it (GET /wa/app/{appId}/template). */
export interface GupshupTemplate { id?: unknown; elementName?: unknown; languageCode?: unknown; status?: unknown; category?: unknown; templateType?: unknown; data?: unknown; containerMeta?: unknown }

/** Gupshup's own template ID, which a message is sent with (a UUID; its documentation also shows one a character longer). */
const TEMPLATE_ID = /^[0-9a-f-]{32,40}$/i;
const text = (value: unknown) => typeof value === "string" ? value : "";

function container(raw: unknown): Record<string, unknown> | null {
  try {
    const value: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
}

/** Whether the blanks read {{1}}, {{2}}, {{3}} from left to right, each once: only then is a plain list of values unambiguous. */
const inOrder = (body: string) => [...body.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].every((match, index) => match[1] === String(index + 1));

/**
 * Gupshup's template as EstateOS shows and sends it, or null when it is not a usable template at all. Only text templates
 * with numbered blanks in the body can be sent: Gupshup takes one list of values "in the order of occurrence", which is
 * unambiguous for the body alone, and files need a public link, which EstateOS does not give out.
 */
export function normalizeGupshupTemplate(raw: GupshupTemplate): WhatsAppTemplate | null {
  const id = text(raw.id);
  if (!TEMPLATE_ID.test(id)) return null;
  const details = container(raw.containerMeta);
  const header = text(details?.header), footer = text(details?.footer);
  const components: MetaTemplate["components"] = [
    ...(header ? [{type: "HEADER", format: "TEXT", text: header}] : []),
    {type: "BODY", text: text(details?.data) || text(raw.data)},
    ...(footer ? [{type: "FOOTER", text: footer}] : []),
    ...(Array.isArray(details?.buttons) && details.buttons.length ? [{type: "BUTTONS", buttons: details.buttons as Array<{type?: string; text?: string; url?: string}>}] : []),
  ];
  const template = normalizeTemplate({id, name: text(raw.elementName), language: text(raw.languageCode), status: text(raw.status), category: text(raw.category), components});
  if (!template) return null;
  const kind = text(raw.templateType).toUpperCase() || "TEXT";
  const reason = kind !== "TEXT" ? `It is ${/^[AEIOU]/.test(kind) ? "an" : "a"} ${kind.toLowerCase().replace(/_/g, " ").slice(0, 30)} template. EstateOS sends only text templates through Gupshup.`
    : template.variables.some(variable => variable.part === "HEADER") ? "Its header has a blank, which EstateOS cannot send through Gupshup yet."
    : !inOrder(template.body) ? "Its blanks are not numbered 1, 2, 3 in the order they appear, so EstateOS cannot be sure which value goes where."
    : null;
  return reason ? {...template, supported: false, unsupportedReason: reason} : template;
}

/** The filled blanks as Gupshup's list of values (normalizeGupshupTemplate allows only blanks numbered in order). */
export const gupshupTemplateParams = (template: Pick<WhatsAppTemplate, "variables">, values: Record<string, string>) =>
  template.variables.filter(variable => variable.part === "BODY").map(variable => (values[variable.id] ?? "").trim());

/** Plain advice after Gupshup's own refusal, by its message (its API gives no codes for these). */
export function gupshupAdvice(status: number, message: string): string {
  if (status === 401 || status === 403 || /authentication|unauthori[sz]ed|api ?key/i.test(message)) return "Copy the App API Key again from Gupshup (your app → Settings) and save it on this channel.";
  if (/app ?id|invalid app/i.test(message)) return "Check the App ID (Gupshup → your app → Settings).";
  if (/wallet|balance/i.test(message)) return "Top up your Gupshup wallet, then try again.";
  if (status === 429) return "Gupshup is receiving too many requests. Wait a minute and try again.";
  return "";
}
