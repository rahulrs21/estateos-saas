/**
 * How a request proves who is calling. The web sends the HttpOnly session cookie; the mobile app
 * sends `Authorization: Bearer <Firebase ID token>` (docs/MOBILE_APP.md).
 *
 * The rule that keeps the two apart: when an Authorization header is present at all, the request
 * is a bearer request and the session cookie is never consulted, even if the token is malformed.
 * That is what makes skipping the cookie CSRF defence safe for bearer requests (request-policy.ts):
 * a forged cross-site request cannot borrow the victim's cookie by adding a header.
 */
export type RequestCredential =
  | { kind: "cookie"; cookie: string | undefined }
  /** idToken is null when the header is present but is not a well-formed bearer JWT. */
  | { kind: "bearer"; idToken: string | null };

/** Firebase ID tokens are around 1 KB; anything far larger is not one. */
export const MAX_AUTHORIZATION_LENGTH = 8 * 1024;
/**
 * Only the JWT shape is checked here; Firebase Admin verifies the token. The signature part may be
 * empty because the Auth Emulator issues unsigned tokens; outside the emulator Admin rejects them.
 */
const BEARER_JWT = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*)$/;

export function requestCredential(authorization: string | null, cookie: string | undefined): RequestCredential {
  if (authorization === null) return { kind: "cookie", cookie };
  const match = authorization.length <= MAX_AUTHORIZATION_LENGTH ? BEARER_JWT.exec(authorization) : null;
  return { kind: "bearer", idToken: match?.[1] ?? null };
}

/** True for every request that requestCredential() treats as a bearer request. */
export function usesAuthorizationHeader(request: Request): boolean {
  return request.headers.get("authorization") !== null;
}
