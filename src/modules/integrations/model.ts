/*
 * Integrations: the names, limits and rules shared by the server, the settings screen and the tests
 * (docs/INTEGRATIONS_PLAN.md, docs/PUBLIC_API.md). Pure, no I/O.
 */

export const API_SCOPES = ["leads:read", "leads:write", "contacts:read", "inventory:read", "deals:read", "webhooks:manage"] as const;
export type ApiScope = (typeof API_SCOPES)[number];
export const API_SCOPE_LABELS: Record<ApiScope, { label: string; description: string }> = {
  "leads:read": { label: "Read leads", description: "Leads and viewings, with contact details" },
  "leads:write": { label: "Create leads", description: "Add leads, and notes on leads" },
  "contacts:read": { label: "Read contacts", description: "Names, email addresses and phone numbers" },
  "inventory:read": { label: "Read listings", description: "Listings and their properties, without unit numbers or internal notes" },
  "deals:read": { label: "Read deals", description: "Deals with their price, stage, client's name and property. Never commission, documents or notes" },
  "webhooks:manage": { label: "Subscribe to events", description: "Lets the app receive the events its other permissions allow. Zapier needs it" },
};
export const isApiScope = (value: string): value is ApiScope => (API_SCOPES as readonly string[]).includes(value);

/** The events an address can listen for. The first part names the record sent with the event. */
export const WEBHOOK_EVENTS = [
  "lead.created", "lead.status_changed", "lead.assigned", "lead.unassigned", "website_form.submitted", "contact.created",
  "viewing.scheduled", "viewing.completed", "listing.created", "listing.status_changed",
  "deal.created", "deal.stage_changed", "deal.won", "deal.lost", "deal.reopened",
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export const WEBHOOK_EVENT_LABELS: Record<WebhookEvent, string> = {
  "lead.created": "New lead", "lead.status_changed": "Lead status changed", "lead.assigned": "Lead assigned", "lead.unassigned": "Lead unassigned",
  "website_form.submitted": "Website form submitted", "contact.created": "New contact", "viewing.scheduled": "Viewing scheduled",
  "viewing.completed": "Viewing completed", "listing.created": "New listing", "listing.status_changed": "Listing status changed",
  "deal.created": "New deal", "deal.stage_changed": "Deal stage changed", "deal.won": "Deal won", "deal.lost": "Deal fell through", "deal.reopened": "Deal reopened",
};
export const isWebhookEvent = (value: string): value is WebhookEvent => (WEBHOOK_EVENTS as readonly string[]).includes(value);

export type RecordKind = "lead" | "contact" | "viewing" | "listing" | "deal";
export function eventRecordKind(event: WebhookEvent): RecordKind {
  if (event === "website_form.submitted") return "lead";
  return event.slice(0, event.indexOf(".")) as RecordKind;
}
/** Listening to an event gives away its record, so it needs the scope that reads that record. */
export function eventScope(event: WebhookEvent): ApiScope {
  const kind = eventRecordKind(event);
  return kind === "contact" ? "contacts:read" : kind === "listing" ? "inventory:read" : kind === "deal" ? "deals:read" : "leads:read";
}
/** What Zapier needs: every permission. */
export const ZAPIER_SCOPES: readonly ApiScope[] = API_SCOPES;

export const MAX_ACTIVE_KEYS = 20;
export const KEY_EXPIRY_DAYS = [30, 90, 365] as const;

/** Minutes to wait after each failed attempt; after the last one the delivery has failed. */
export const RETRY_DELAYS_MINUTES = [1, 5, 30, 120, 360, 1440] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MINUTES.length + 1;
export const FAILING_LIMIT_MS = 3 * 86_400_000;

/** When to try again after the given attempt (1 is the first) failed, or null when it was the last. */
export function nextAttemptAt(attempt: number, now: number): string | null {
  const minutes = RETRY_DELAYS_MINUTES[attempt - 1];
  return minutes === undefined ? null : new Date(now + minutes * 60_000).toISOString();
}

export type AttemptOutcome = { delivered: true; status: number } | { delivered: false; status: number | null; errorCode: string };
/** What an address's answer means: any 2xx is a delivery; a redirect is never followed. */
export function classifyResponse(status: number): AttemptOutcome {
  if (status >= 200 && status < 300) return { delivered: true, status };
  if (status >= 300 && status < 400) return { delivered: false, status, errorCode: "REDIRECT" };
  if (status === 410) return { delivered: false, status, errorCode: "GONE" };
  return { delivered: false, status, errorCode: `HTTP_${status}` };
}
/** Whether an address must be switched off after a failure: it said it is gone, or it has failed for three days. */
export function switchOffReason(outcome: AttemptOutcome, failingSince: string | null, now: number): "GONE" | "FAILING" | null {
  if (outcome.delivered) return null;
  if (outcome.errorCode === "GONE") return "GONE";
  return failingSince !== null && now - Date.parse(failingSince) >= FAILING_LIMIT_MS ? "FAILING" : null;
}

export interface DueDelivery { organizationId: string; id: string; endpointId: string; attempts: number }
/** Due deliveries per address, in order and at most 20 each, so one busy address cannot hold up the others. */
export function shareOut(rows: DueDelivery[], perEndpoint = 20): DueDelivery[][] {
  const lanes = new Map<string, DueDelivery[]>();
  for (const row of rows) {
    const key = `${row.organizationId}:${row.endpointId}`, lane = lanes.get(key) ?? [];
    if (lane.length < perEndpoint) lane.push(row);
    lanes.set(key, lane);
  }
  return [...lanes.values()];
}

export function deliveryErrorLabel(code: string | null | undefined): string {
  if (!code) return "Unknown error";
  const http = /^HTTP_(\d{3})$/.exec(code);
  if (http) return `The address answered with error ${http[1]}`;
  return ({
    GONE: "The address says it no longer exists", REDIRECT: "The address redirects elsewhere, which is not followed", TIMEOUT: "The address did not answer within 10 seconds",
    DNS: "The address could not be found", PRIVATE_ADDRESS: "The address points to a private network, which is not allowed", CONNECTION: "The connection to the address failed",
    TLS: "The address has no valid security certificate", ENDPOINT_OFF: "The webhook was off", KEY_UNAVAILABLE: "The app's key was revoked or has expired",
    RECORD_UNAVAILABLE: "The record could no longer be read", SECRET_UNAVAILABLE: "The signing secret could not be read. Remove the webhook and add it again",
    INTERNAL: "EstateOS could not prepare the message",
  } as Record<string, string>)[code] ?? "The message could not be delivered";
}
export const OFF_REASON_LABELS: Record<string, string> = {
  MANUAL: "Switched off by an administrator", GONE: "Switched off: the address says it no longer exists",
  FAILING: "Switched off after 3 days of errors", KEY_REVOKED: "Switched off: the app's key was revoked",
};

/** One row of Settings → Integrations. Counts and dates only. */
export type AppState = "CONNECTED" | "ATTENTION" | "NOT_CONNECTED" | "PLANNED";
export interface IntegrationApp {
  id: string; name: string; description: string; state: AppState;
  /** "2 numbers", "1 Page"; null when there is nothing to count. */
  summary: string | null;
  lastActivityAt: string | null;
  /** The screen that manages it; null for a planned app. */
  href: string | null;
  note: string | null;
}

export interface OverviewRows {
  channels: Array<{ provider: string; connectionStatus: string; lastEventAt?: string | null }>;
  metaPages: Array<{ status: string; lastLeadAt?: string | null }>;
  metaAdAccounts: Array<{ status: string; lastSyncedAt?: string | null }>;
  adPlatformAccounts: Array<{ platform: string; status: string; lastSyncedAt?: string | null }>;
  callProviders: Array<{ connectionStatus: string; lastWebhookAt?: string | null }>;
  portals: Array<{ status: string }>;
  webhooks: Array<{ url: string; status: string; lastDeliveredAt?: string | null }>;
  /** `working`: not revoked or expired, and its creator is still an owner or administrator. */
  keys: Array<{ name: string; working: boolean; lastUsedAt: string | null }>;
  mailchimp?: { status: string; audienceName?: string | null; lastSyncedAt?: string | null; lastErrorCode?: string | null } | null;
}

const latest = (values: Array<string | null | undefined>) => values.filter((value): value is string => Boolean(value)).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
const count = (total: number, one: string, many: string) => total ? `${total} ${total === 1 ? one : many}` : null;
const stateOf = (good: number, bad: number): AppState => bad ? "ATTENTION" : good ? "CONNECTED" : "NOT_CONNECTED";

export function isZapierUrl(url: string) {
  try { return /(^|\.)zapier\.com$/.test(new URL(url).hostname); } catch { return false; }
}

/** Zapier's own keys, known by the name the Zapier steps give them: EstateOS is not told which app holds a key. */
const isZapierKey = (name: string) => /zapier/i.test(name);

/** The apps in the order they are shown, each with the state its own records say. */
export function integrationApps(rows: OverviewRows): IntegrationApp[] {
  const channel = (providers: string[]) => {
    const list = rows.channels.filter(row => providers.includes(row.provider));
    const good = list.filter(row => row.connectionStatus === "VERIFIED").length;
    const bad = list.filter(row => row.connectionStatus === "ERROR").length;
    return { good, bad, lastActivityAt: latest(list.map(row => row.lastEventAt)) };
  };
  const whatsapp = channel(["WHATSAPP_CLOUD"]), gupshup = channel(["GUPSHUP"]), gmail = channel(["GMAIL"]), microsoft = channel(["MICROSOFT_365"]);
  const pages = { good: rows.metaPages.filter(row => row.status === "ACTIVE").length, bad: rows.metaPages.filter(row => row.status === "NEEDS_RECONNECT").length };
  const ads = (list: Array<{ status: string; lastSyncedAt?: string | null }>) => {
    const bad = list.filter(row => row.status === "NEEDS_RECONNECT").length;
    return { state: stateOf(list.length - bad, bad), summary: count(list.length, "ad account", "ad accounts"), lastActivityAt: latest(list.map(row => row.lastSyncedAt)) };
  };
  const mailbox = (mail: ReturnType<typeof channel>) => ({ state: stateOf(mail.good, mail.bad), summary: count(mail.good + mail.bad, "mailbox", "mailboxes"), lastActivityAt: mail.lastActivityAt });
  const phone = { good: rows.callProviders.filter(row => row.connectionStatus === "VERIFIED").length, bad: rows.callProviders.filter(row => row.connectionStatus === "ERROR").length };
  const zaps = rows.webhooks.filter(row => row.status === "ACTIVE" && isZapierUrl(row.url));
  // A Zap that only sends leads here has no webhook. Zapier tests a key when it is connected, so a used key is a connection.
  const zapierKeys = rows.keys.filter(key => key.working && key.lastUsedAt && isZapierKey(key.name));
  return [
    { id: "zapier", name: "Zapier", description: "Send leads to and from thousands of other apps", state: stateOf(zaps.length + zapierKeys.length, 0),
      summary: count(zaps.length, "event subscription", "event subscriptions") ?? count(zapierKeys.length, "key in use", "keys in use"),
      lastActivityAt: latest([...zaps.map(row => row.lastDeliveredAt), ...zapierKeys.map(key => key.lastUsedAt)]), href: null, note: "Private app, by invitation." },
    { id: "whatsapp", name: "WhatsApp Business", description: "Customer messages in the shared inbox, through Meta", state: stateOf(whatsapp.good, whatsapp.bad),
      summary: count(whatsapp.good + whatsapp.bad, "number", "numbers"), lastActivityAt: whatsapp.lastActivityAt, href: "/inbox/settings", note: null },
    { id: "gmail", name: "Gmail", description: "Google mailboxes in the shared inbox", ...mailbox(gmail), href: "/inbox/settings", note: null },
    { id: "microsoft-365", name: "Microsoft 365", description: "Outlook mailboxes in the shared inbox", ...mailbox(microsoft), href: "/inbox/settings", note: null },
    { id: "meta-lead-ads", name: "Meta Lead Ads", description: "Leads from Facebook and Instagram forms", state: stateOf(pages.good, pages.bad),
      summary: count(pages.good + pages.bad, "Page", "Pages"), lastActivityAt: latest(rows.metaPages.map(row => row.lastLeadAt)), href: "/settings/meta-lead-ads", note: null },
    { id: "meta-ads", name: "Meta Ads", description: "Facebook and Instagram campaign spend, for cost per lead", ...ads(rows.metaAdAccounts), href: "/workspace/marketing/ad-accounts", note: null },
    { id: "google-ads", name: "Google Ads", description: "Google campaign spend, for cost per lead", ...ads(rows.adPlatformAccounts.filter(row => row.platform === "GOOGLE")), href: "/workspace/marketing/ad-accounts", note: null },
    { id: "phone", name: "Phone providers", description: "Business calls and AI calling", state: stateOf(phone.good, phone.bad),
      summary: count(phone.good + phone.bad, "provider", "providers"), lastActivityAt: latest(rows.callProviders.map(row => row.lastWebhookAt)), href: "/communications/settings", note: null },
    { id: "portals", name: "Property portals", description: "Property Finder, Bayut and Dubizzle",
      state: stateOf(rows.portals.filter(row => row.status === "CONNECTED").length, rows.portals.filter(row => row.status === "ERROR").length),
      summary: null, lastActivityAt: null, href: "/settings/property-portals", note: "Listings can be checked for each portal. Publishing is not available yet." },
    { id: "mailchimp", name: "Mailchimp", description: "Email lists for contacts who agreed to marketing", 
      state: !rows.mailchimp ? "NOT_CONNECTED" : rows.mailchimp.status === "ACTIVE" ? "CONNECTED" : "ATTENTION",
      summary: rows.mailchimp ? rows.mailchimp.status === "ACTIVE" ? `audience ${rows.mailchimp.audienceName ?? ""}`.trim() : rows.mailchimp.status === "NEEDS_RECONNECT" ? "connect it again" : "choose an audience" : null,
      lastActivityAt: rows.mailchimp?.lastSyncedAt ?? null, href: "/settings/integrations/mailchimp", note: null },
    { id: "gupshup", name: "Gupshup WhatsApp", description: "WhatsApp in the shared inbox, through a Gupshup account", state: stateOf(gupshup.good, gupshup.bad),
      summary: count(gupshup.good + gupshup.bad, "number", "numbers"), lastActivityAt: gupshup.lastActivityAt, href: "/inbox/settings", note: "Not tested with a live Gupshup account yet." },
  ];
}
