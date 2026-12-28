"use strict";

/** The EstateOS address, set once per app version with "zapier env:set" (README.md). */
function baseUrl() {
  const value = process.env.ESTATEOS_URL;
  if (!value) throw new Error("ESTATEOS_URL is not set for this version of the Zapier app.");
  const parsed = new URL(value);
  const local = parsed.protocol === "http:" && parsed.hostname === "127.0.0.1"; // the tests
  if (parsed.protocol !== "https:" && !local) throw new Error("ESTATEOS_URL must start with https://.");
  return `${parsed.origin}/api/v1`;
}
const url = path => `${baseUrl()}${path}`;

/** The key goes to EstateOS and nowhere else. */
function addApiKey(request, z, bundle) {
  if (bundle.authData.apiKey && request.url.startsWith(`${baseUrl()}/`)) request.headers.Authorization = `Bearer ${bundle.authData.apiKey}`;
  return request;
}

/** EstateOS explains every refusal in one sentence: show it, instead of a bare status code. Zapier itself waits and retries after a 429. */
function readErrors(response, z) {
  if (response.status < 400 || response.request.skipThrowForStatus) return response;
  const { error } = response.data || {};
  const message = (error && error.message) || `EstateOS answered with error ${response.status}. Try again later.`;
  throw new z.errors.Error(message, (error && error.code) || "EstateOSError", response.status);
}

module.exports = { addApiKey, readErrors, url };
