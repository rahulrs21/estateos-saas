import { z } from "zod";
import { normalizeCallNumber } from "../communications/phone";

/*
 * "Connect your UAE line" (2026-12-21): a company connects the SIP line its UAE
 * carrier (du or e&) gave it, so AI calls show the company's own UAE number.
 * Twilio cannot do this: its UAE numbers are inbound-only, and it refused a
 * verified UAE number as caller ID (error 32204). The SIP password goes straight
 * to Retell, which places the calls through the line; EstateOS never stores it.
 * Pure, so the checks are tested without Retell.
 */

export const SIP_TRANSPORTS = ["TCP", "TLS", "UDP"] as const;
export type SipTransport = (typeof SIP_TRANSPORTS)[number];

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** Private, loopback and link-local addresses: a carrier's SIP server is never one of these. */
function isPrivateIpv4(parts: number[]) {
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}

/**
 * The SIP server address as Retell expects it: "host" or "host:port", without "sip:",
 * user parts or parameters. Returns null when it is not a public host name or address.
 */
export function normalizeSipServer(value: string): string | null {
  let text = value.trim().toLowerCase().replace(/^sips?:\/*/, "").replace(/^[^@]*@/, "").split(/[;?/]/)[0] ?? "";
  if (!text) return null;
  let port: number | null = null;
  const portMatch = /^(.*):(\d{1,5})$/.exec(text);
  if (portMatch) { text = portMatch[1]; port = Number(portMatch[2]); }
  if (port !== null && (port < 1 || port > 65535)) return null;
  if (text === "localhost" || text.endsWith(".local") || text.endsWith(".internal")) return null;
  const ip = IPV4.exec(text);
  if (ip) {
    const parts = ip.slice(1, 5).map(Number);
    if (parts.some(part => part > 255) || isPrivateIpv4(parts)) return null;
  } else if (!HOSTNAME.test(text) || /^\d+(\.\d+)*$/.test(text)) return null;
  return port === null ? text : `${text}:${port}`;
}

/**
 * Twilio cannot carry a UAE caller ID for AI calls: its UAE numbers are inbound-only and it refused a
 * verified UAE number on its SIP trunk (error 32204, 2026-12-21). Connecting a UAE number through a
 * Twilio trunk would switch every AI call to a line that fails, so such servers are refused.
 */
export function isTwilioSipServer(server: string): boolean {
  const host = (normalizeSipServer(server) ?? server.trim().toLowerCase()).replace(/:\d+$/, "");
  return host === "twilio.com" || host.endsWith(".twilio.com");
}

export const TWILIO_SIP_MESSAGE = "This is a Twilio address. Twilio cannot show a UAE number on AI calls, so every call would fail. Use the SIP server from your du or e& SIP trunk email.";

/** A UAE number in international form, or null. The calling line must be a UAE number registered to the company. */
export function normalizeUaeLineNumber(value: string): string | null {
  const number = normalizeCallNumber(value);
  return number && /^\+971\d{7,9}$/.test(number) ? number : null;
}

export const sipLineSchema = z.strictObject({
  phoneNumber: z.string().trim().min(5).max(32)
    .transform((value, context) => normalizeUaeLineNumber(value) ?? (context.addIssue({code: "custom", message: "Enter the UAE number of the line with +971, for example +971 4 123 4567."}), z.NEVER)),
  sipServer: z.string().trim().min(3).max(260)
    .transform((value, context) => normalizeSipServer(value) ?? (context.addIssue({code: "custom", message: "Enter the SIP server your carrier gave you, for example sip.example.ae or sip.example.ae:5060."}), z.NEVER))
    .refine(value => !isTwilioSipServer(value), TWILIO_SIP_MESSAGE),
  username: z.string().trim().min(1, "Enter the SIP username.").max(128).regex(/^\S+$/, "The SIP username has no spaces."),
  // Not trimmed: a password may legitimately start or end with any character.
  password: z.string().min(1, "Enter the SIP password.").max(128),
  transport: z.enum(SIP_TRANSPORTS).default("TCP"),
  registered: z.literal(true, {error: "Confirm the number is registered to your company."}),
});
export type SipLineInput = z.output<typeof sipLineSchema>;

/** The Retell request that connects (or reconnects) the line with the company's AI agent. */
export function retellSipLineRequest(input: SipLineInput, agentId: string, nickname: string) {
  return {
    phone_number: input.phoneNumber,
    termination_uri: input.sipServer,
    sip_trunk_auth_username: input.username,
    sip_trunk_auth_password: input.password,
    transport: input.transport,
    nickname: nickname.slice(0, 80),
    outbound_agents: [{agent_id: agentId, weight: 1}],
    // AI follow-up calls only call UAE numbers (the company's calling rules check each call too).
    allowed_outbound_country_list: ["AE"],
  };
}

export type SipLineFailure = "ALREADY_ELSEWHERE" | "REJECTED" | "NOT_AUTHORIZED" | "UNAVAILABLE";

/** A provider error as a reason and a message the company can act on; the password never appears in it. */
export function sipLineFailure(status: number | undefined, message: string, password: string): {reason: SipLineFailure; message: string} {
  // Classified on the provider's own words; only the text shown has the password masked.
  const said = (password ? message.split(password).join("•••") : message).replace(/\s+/g, " ").trim().slice(0, 200);
  if (status === 409 || /already exist/i.test(message)) {
    return {reason: "ALREADY_ELSEWHERE", message: "This number is already connected to another AI calling account. Remove it there first, or contact EstateOS support."};
  }
  if (status === 401 || status === 403) return {reason: "NOT_AUTHORIZED", message: "EstateOS's AI calling account refused the request. Contact EstateOS support."};
  if (status !== undefined && status >= 400 && status < 500) return {reason: "REJECTED", message: `The line details were not accepted${said ? `: ${said}` : ""}. Check them against your carrier's email.`};
  return {reason: "UNAVAILABLE", message: "The AI calling service could not be reached. Nothing was changed; try again in a minute."};
}
