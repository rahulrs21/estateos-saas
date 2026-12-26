import { lookup as dnsLookup } from "node:dns/promises";
import { request as httpsRequest, type RequestOptions } from "node:https";
import type { LookupFunction } from "node:net";
import { checkWebhookUrl, isPublicAddress } from "./address";
import { classifyResponse, type AttemptOutcome } from "./model";

/*
 * Sends one webhook message (docs/PUBLIC_API.md#addresses). The name is resolved once, every address it has must be
 * public, and the connection goes to those checked addresses, so a name that changes in between (DNS rebinding) cannot
 * reach a private machine. Redirects are not followed and the answer's body is never read.
 */

export const SEND_TIMEOUT_MS = 10_000;
interface Resolved { address: string; family: number }
export type Resolver = (host: string) => Promise<Resolved[]>;
export type Requester = (options: RequestOptions, body: string) => Promise<number>;

const resolveName: Resolver = host => dnsLookup(host, { all: true, verbatim: true });

/** The public addresses of a host, or why it cannot be used. */
export async function resolvePublic(host: string, resolver: Resolver = resolveName): Promise<{ ok: true; addresses: Resolved[] } | { ok: false; errorCode: "DNS" | "PRIVATE_ADDRESS" }> {
  let addresses: Resolved[];
  try { addresses = await resolver(host); } catch { return { ok: false, errorCode: "DNS" }; }
  if (!addresses.length) return { ok: false, errorCode: "DNS" };
  return addresses.every(entry => isPublicAddress(entry.address)) ? { ok: true, addresses } : { ok: false, errorCode: "PRIVATE_ADDRESS" };
}

const requestStatus: Requester = (options, body) => new Promise((resolve, reject) => {
  const request = httpsRequest(options, response => {
    const status = response.statusCode ?? 0;
    response.destroy();
    resolve(status);
  });
  request.on("error", reject);
  request.end(body);
});

function failureCode(error: unknown) {
  const { name, code } = (typeof error === "object" && error !== null ? error : {}) as { name?: string; code?: string };
  if (name === "AbortError" || name === "TimeoutError" || code === "ABORT_ERR" || code === "ETIMEDOUT") return "TIMEOUT";
  return /CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY|ALTNAME/.test(code ?? "") ? "TLS" : "CONNECTION";
}

export async function sendWebhook(target: string, body: string, headers: Record<string, string>, deps: { resolver?: Resolver; requester?: Requester; timeoutMs?: number } = {}): Promise<AttemptOutcome> {
  const checked = checkWebhookUrl(target);
  if (!checked.ok) return { delivered: false, status: null, errorCode: "PRIVATE_ADDRESS" };
  const signal = AbortSignal.timeout(deps.timeoutMs ?? SEND_TIMEOUT_MS);
  const expired = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
  expired.catch(() => undefined);
  try {
    // The limit covers the name lookup too, which cannot be cancelled itself.
    const resolved = await Promise.race([resolvePublic(checked.url.hostname, deps.resolver), expired]);
    if (!resolved.ok) return { delivered: false, status: null, errorCode: resolved.errorCode };
    const { addresses } = resolved;
    const lookup = ((_host: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) => {
      if (options.all) callback(null, addresses); else callback(null, addresses[0].address, addresses[0].family);
    }) as unknown as LookupFunction;
    const status = await (deps.requester ?? requestStatus)({
      protocol: "https:", hostname: checked.url.hostname, servername: checked.url.hostname, port: 443, path: `${checked.url.pathname}${checked.url.search}`,
      method: "POST", lookup, agent: false, signal,
      headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body), "User-Agent": "EstateOS-Webhooks/1", Accept: "*/*" },
    }, body);
    return classifyResponse(status);
  } catch (error) { return { delivered: false, status: null, errorCode: failureCode(error) }; }
}
