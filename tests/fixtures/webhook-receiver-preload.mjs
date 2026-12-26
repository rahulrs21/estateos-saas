// Loaded only into the isolated test server of tests/integrations-e2e.browser.mjs. Names ending in ".estateos-e2e.alt"
// (".alt" never exists in DNS) appear to have a public address, and requests to them go to the test's receiver on this
// computer. Everything else is untouched, and nothing leaves this computer.
import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";

const port = Number(process.env.ESTATEOS_E2E_RECEIVER_PORT);
const mine = host => typeof host === "string" && host.endsWith(".estateos-e2e.alt");
const { lookup } = dns, { request } = https;
if (port) {
  dns.lookup = (host, options) => mine(host) ? Promise.resolve(options?.all ? [{ address: "93.184.215.14", family: 4 }] : { address: "93.184.215.14", family: 4 }) : lookup(host, options);
  https.request = (options, ...rest) => mine(options?.hostname)
    ? http.request({ hostname: "127.0.0.1", port, path: options.path, method: options.method, signal: options.signal, headers: { ...options.headers, Host: options.hostname } }, ...rest)
    : request(options, ...rest);
  syncBuiltinESMExports();
}
