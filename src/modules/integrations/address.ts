import { BlockList, isIP } from "node:net";

/*
 * Which webhook addresses EstateOS may call (docs/PUBLIC_API.md#addresses). A customer types the address, so without
 * these rules it could make our server call machines inside our own network (server-side request forgery):
 * https on the normal port, a public host name (never an IP address), no user name or password, and every IP address
 * the name resolves to must be public. The request then goes to exactly the addresses that were checked.
 */

const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(network, prefix, "ipv4");
// Inside 2000::/3, the only public range: special-purpose, documentation and 6to4 (which carries an IPv4 address).
for (const [network, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) blocked.addSubnet(network, prefix, "ipv6");
const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !blocked.check(address, "ipv4");
  // Everything outside 2000::/3 (loopback, link-local, unique local, IPv4-mapped, NAT64, multicast) is refused.
  if (version === 6) return globalIpv6.check(address, "ipv6") && !blocked.check(address, "ipv6");
  return false;
}

export type AddressCheck = { ok: true; url: URL } | { ok: false; message: string };
/** The form of an address, before any name is resolved. */
export function checkWebhookUrl(value: string): AddressCheck {
  let url: URL;
  try { url = new URL(value.trim()); } catch { return { ok: false, message: "Enter a full address, for example https://example.com/estateos." }; }
  if (url.protocol !== "https:") return { ok: false, message: "The address must start with https://." };
  if (url.port) return { ok: false, message: "The address must use the normal https port." };
  if (url.username || url.password) return { ok: false, message: "The address must not contain a user name or password." };
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") || isIP(host)) return { ok: false, message: "Use a domain name, not an IP address." };
  if (!host.includes(".") || /\.(localhost|local|internal|test|invalid|example)$/.test(host)) return { ok: false, message: "The address must be reachable from the internet." };
  url.hash = "";
  if (url.toString().length > 2000) return { ok: false, message: "The address is too long." };
  return { ok: true, url };
}
