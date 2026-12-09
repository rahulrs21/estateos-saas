import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_AUTHORIZATION_LENGTH, requestCredential, usesAuthorizationHeader } from "../src/modules/auth/server/credentials";
import { AuthRequestError, validateCsrfRequest, validateMutationRequest } from "../src/modules/auth/server/request-policy";
import { verifyBearerToken, verifyRequestCredential, type SessionAuthGateway } from "../src/modules/auth/server/session-core";

// The mobile app authenticates with `Authorization: Bearer <Firebase ID token>` (docs/MOBILE_APP.md).

const origin = "https://crm.example.test";
const jwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.c2lnbmF0dXJl";
type Claims = Awaited<ReturnType<SessionAuthGateway["verifyIdToken"]>>;

function claims(overrides: Partial<Claims> = {}): Claims {
  return { uid: "agent-uid", email: "agent@example.test", email_verified: true, firebase: { sign_in_provider: "password" }, auth_time: 1, ...overrides };
}

function providerError(code: string) {
  return Object.assign(new Error("provider detail that must not leak"), { code });
}

function gateway(options: { claims?: Claims; tokenFailure?: Error; sessionFailure?: Error } = {}) {
  const calls = { tokens: [] as { token: string; checkRevoked: boolean }[], cookies: [] as string[] };
  const auth: SessionAuthGateway = {
    async verifyIdToken(token, checkRevoked) {
      calls.tokens.push({ token, checkRevoked });
      if (options.tokenFailure) throw options.tokenFailure;
      return options.claims ?? claims();
    },
    async verifySessionCookie(cookie) {
      calls.cookies.push(cookie);
      if (options.sessionFailure) throw options.sessionFailure;
      return options.claims ?? claims();
    },
    async createSessionCookie() { throw new Error("bearer requests never create cookies"); },
    async revokeRefreshTokens() { throw new Error("bearer requests never revoke"); },
  };
  return { auth, calls };
}

function apiRequest(headers: Record<string, string>) {
  return new Request(`${origin}/api/leads`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: "{}" });
}

const rejectsWith = (code: string) => (error: unknown) => error instanceof AuthRequestError && error.code === code && error.status === 403;

test("without an Authorization header the request uses the session cookie", () => {
  assert.deepEqual(requestCredential(null, "cookie-value"), { kind: "cookie", cookie: "cookie-value" });
  assert.deepEqual(requestCredential(null, undefined), { kind: "cookie", cookie: undefined });
});

test("an Authorization header always makes a bearer request, and the cookie is dropped", () => {
  assert.deepEqual(requestCredential(`Bearer ${jwt}`, "cookie-value"), { kind: "bearer", idToken: jwt });
  // Emulator tokens are unsigned ("header.payload."); Firebase Admin, not this parser, decides validity.
  assert.deepEqual(requestCredential("Bearer aaa.bbb.", undefined), { kind: "bearer", idToken: "aaa.bbb." });
  for (const header of ["", "Bearer", "Bearer ", `bearer ${jwt}`, `Basic ${jwt}`, `Bearer  ${jwt}`, `Bearer ${jwt} extra`, "Bearer not-a-jwt", `Bearer ${jwt}\n`, `Bearer ${"a".repeat(MAX_AUTHORIZATION_LENGTH)}.b.c`]) {
    assert.deepEqual(requestCredential(header, "cookie-value"), { kind: "bearer", idToken: null }, `malformed header ${JSON.stringify(header.slice(0, 20))} must not fall back to the cookie`);
  }
});

test("usesAuthorizationHeader agrees with requestCredential, including an empty header", () => {
  assert.equal(usesAuthorizationHeader(apiRequest({})), false);
  assert.equal(usesAuthorizationHeader(apiRequest({ authorization: "" })), true);
  assert.equal(usesAuthorizationHeader(apiRequest({ authorization: "Basic abc" })), true);
});

test("a valid ID token is verified with the revocation check and the same identity policy as cookies", async () => {
  const { auth, calls } = gateway();
  assert.deepEqual(await verifyBearerToken(jwt, auth), { uid: "agent-uid", email: "agent@example.test", emailVerified: true });
  assert.deepEqual(calls.tokens, [{ token: jwt, checkRevoked: true }]);
});

test("a bearer token never needs a recent sign-in, unlike issuing a cookie", async () => {
  const { auth } = gateway({ claims: claims({ auth_time: 1 }) });
  assert.ok(await verifyBearerToken(jwt, auth));
});

test("expired, revoked, disabled or invalid tokens are not signed in", async () => {
  for (const code of ["auth/id-token-expired", "auth/id-token-revoked", "auth/user-disabled", "auth/invalid-id-token", "auth/argument-error", "auth/user-not-found"]) {
    const { auth } = gateway({ tokenFailure: providerError(code) });
    assert.equal(await verifyBearerToken(jwt, auth), null, code);
  }
});

test("unverified email and non-password sign-ins are refused, as for cookies", async () => {
  assert.equal(await verifyBearerToken(jwt, gateway({ claims: claims({ email_verified: false }) }).auth), null);
  assert.equal(await verifyBearerToken(jwt, gateway({ claims: claims({ firebase: { sign_in_provider: "google.com" } }) }).auth), null);
  assert.equal(await verifyBearerToken(jwt, gateway({ claims: claims({ firebase: { sign_in_provider: "custom" } }) }).auth), null);
  assert.equal(await verifyBearerToken(jwt, gateway({ claims: claims({ email: undefined }) }).auth), null);
});

test("role or organization claims inside a token are never turned into authorization", async () => {
  const forged = { ...claims(), role: "OWNER", organizationId: "other-company", admin: true } as Claims;
  assert.deepEqual(await verifyBearerToken(jwt, gateway({ claims: forged }).auth), { uid: "agent-uid", email: "agent@example.test", emailVerified: true });
});

test("a provider outage fails closed instead of signing anyone in", async () => {
  await assert.rejects(verifyBearerToken(jwt, gateway({ tokenFailure: new Error("network down") }).auth), { code: "AUTH_UNAVAILABLE", status: 503 });
});

test("a missing token is not signed in and is not sent to Firebase", async () => {
  const { auth, calls } = gateway();
  assert.equal(await verifyBearerToken(null, auth), null);
  assert.equal(calls.tokens.length, 0);
});

test("a bearer request is verified only by its token, never by a cookie sent alongside", async () => {
  const valid = gateway();
  await verifyRequestCredential(requestCredential(`Bearer ${jwt}`, "victim-cookie"), valid.auth);
  assert.deepEqual(valid.calls.cookies, [], "the cookie is not consulted");

  const broken = gateway();
  assert.equal(await verifyRequestCredential(requestCredential("Bearer garbage", "victim-cookie"), broken.auth), null);
  assert.deepEqual(broken.calls.cookies, [], "a malformed header does not fall back to the cookie");

  const revoked = gateway({ tokenFailure: providerError("auth/id-token-revoked") });
  assert.equal(await verifyRequestCredential(requestCredential(`Bearer ${jwt}`, "victim-cookie"), revoked.auth), null);
  assert.deepEqual(revoked.calls.cookies, []);
});

test("cookie requests still go through the session cookie", async () => {
  const { auth, calls } = gateway();
  assert.ok(await verifyRequestCredential(requestCredential(null, "session-cookie"), auth));
  assert.deepEqual(calls.cookies, ["session-cookie"]);
  assert.equal(calls.tokens.length, 0);
});

test("bearer mutations need no CSRF token or Origin, like a native app sends", () => {
  assert.doesNotThrow(() => validateMutationRequest(apiRequest({ authorization: `Bearer ${jwt}` }), { origin, csrfToken: undefined }));
  assert.doesNotThrow(() => validateMutationRequest(apiRequest({ authorization: `Bearer ${jwt}`, origin }), { origin, csrfToken: undefined }));
});

test("bearer requests carrying cross-site browser signals are refused", () => {
  assert.throws(() => validateMutationRequest(apiRequest({ authorization: `Bearer ${jwt}`, "sec-fetch-site": "cross-site" }), { origin, csrfToken: undefined }), rejectsWith("UNTRUSTED_ORIGIN"));
  assert.throws(() => validateMutationRequest(apiRequest({ authorization: `Bearer ${jwt}`, origin: "https://attacker.example" }), { origin, csrfToken: undefined }), rejectsWith("UNTRUSTED_ORIGIN"));
  assert.throws(() => validateCsrfRequest(apiRequest({ authorization: `Bearer ${jwt}`, "sec-fetch-site": "cross-site" }), origin), rejectsWith("UNTRUSTED_ORIGIN"));
});

test("cookie mutations still need the Origin and the CSRF token", () => {
  assert.throws(() => validateMutationRequest(apiRequest({}), { origin, csrfToken: "A".repeat(43) }), rejectsWith("UNTRUSTED_ORIGIN"));
  assert.throws(() => validateMutationRequest(apiRequest({ origin }), { origin, csrfToken: "A".repeat(43) }), rejectsWith("INVALID_CSRF"));
  assert.doesNotThrow(() => validateMutationRequest(apiRequest({ origin, "x-csrf-token": "A".repeat(43) }), { origin, csrfToken: "A".repeat(43) }));
});

test("the endpoints that create or end the cookie session refuse bearer requests", () => {
  assert.throws(() => validateMutationRequest(apiRequest({ authorization: `Bearer ${jwt}` }), { origin, csrfToken: undefined, cookieSessionOnly: true }), rejectsWith("COOKIE_SESSION_ONLY"));
  // Even a request that also carries a valid browser CSRF pair is refused once it has a bearer header.
  assert.throws(() => validateMutationRequest(apiRequest({ authorization: `Bearer ${jwt}`, origin, "x-csrf-token": "A".repeat(43) }), { origin, csrfToken: "A".repeat(43), cookieSessionOnly: true }), rejectsWith("COOKIE_SESSION_ONLY"));
  assert.doesNotThrow(() => validateMutationRequest(apiRequest({ origin, "x-csrf-token": "A".repeat(43) }), { origin, csrfToken: "A".repeat(43), cookieSessionOnly: true }));
});
