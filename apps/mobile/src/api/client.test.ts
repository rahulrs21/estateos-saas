import { meSchema } from "@estateos/shared/mobile";
import { z } from "zod";

import { ApiError, createApiClient } from "./client";

const BASE = "https://crm.example.test";

type Call = { url: string; init: RequestInit };
function server(...responses: (Response | Error)[]) {
  const calls: Call[] = [];
  const fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const headers = (call: Call | undefined) => (call?.init.headers ?? {}) as Record<string, string>;
const anything = z.unknown();

function client(fetch: typeof globalThis.fetch, tokens: (string | null)[] = ["token-1", "token-2"]) {
  const getToken = jest.fn(async (force: boolean) => (force ? tokens[1] : tokens[0]) ?? null);
  const onSessionEnded = jest.fn();
  return { api: createApiClient({ baseUrl: `${BASE}/`, getToken, onSessionEnded, fetch }), getToken, onSessionEnded };
}

const me = {
  user: { uid: "u1", email: "agent@example.test", displayName: "Aisha" },
  companies: [{ id: "c1", name: "Demo Realty", role: "AGENT" }],
  activeCompany: { id: "c1", name: "Demo Realty", role: "AGENT" },
  hasPendingInvitations: false,
};

describe("createApiClient", () => {
  it("sends the ID token and company, and returns validated data", async () => {
    const { fetch, calls } = server(json(200, { data: me }));
    const { api } = client(fetch);
    await expect(api.request("/api/me", { schema: meSchema, organizationId: "c1" })).resolves.toEqual(me);
    expect(calls[0]?.url).toBe(`${BASE}/api/me`);
    expect(headers(calls[0])).toMatchObject({ Authorization: "Bearer token-1", "x-estateos-organization": "c1", Accept: "application/json" });
    expect(headers(calls[0])["Content-Type"]).toBeUndefined();
  });

  it("sends JSON bodies", async () => {
    const { fetch, calls } = server(json(200, { data: { ok: true } }));
    await client(fetch).api.request("/api/organizations/switch", { method: "POST", body: { organizationId: "c2" }, schema: anything });
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBe(JSON.stringify({ organizationId: "c2" }));
    expect(headers(calls[0])["Content-Type"]).toBe("application/json");
  });

  it("never sends the token outside this server's API", async () => {
    const { fetch } = server();
    const { api, getToken } = client(fetch);
    for (const path of ["https://evil.example/api/me", "//evil.example/api/me", "/login", "/api/../login", "api/me", "/api/me#x"]) {
      await expect(api.request(path, { schema: anything })).rejects.toMatchObject({ code: "INVALID_PATH" });
    }
    expect(getToken).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("retries once with a refreshed token after a 401", async () => {
    const { fetch, calls } = server(json(401, { error: { code: "UNAUTHENTICATED", message: "Sign in" } }), json(200, { data: me }));
    const { api, getToken, onSessionEnded } = client(fetch);
    await expect(api.request("/api/me", { schema: meSchema })).resolves.toEqual(me);
    expect(getToken).toHaveBeenLastCalledWith(true);
    expect(headers(calls[1]).Authorization).toBe("Bearer token-2");
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it("ends the session when even a fresh token is refused", async () => {
    const refused = () => json(401, { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
    const { fetch } = server(refused(), refused());
    const { api, onSessionEnded } = client(fetch);
    await expect(api.request("/api/me", { schema: meSchema })).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
  });

  it("does not call the server without a signed-in user", async () => {
    const { fetch } = server();
    const { api } = client(fetch, [null, null]);
    await expect(api.request("/api/me", { schema: meSchema })).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("public endpoints carry no token and never retry", async () => {
    const { fetch, calls } = server(json(200, { data: { minSupportedVersion: "0.1.0", latestVersion: "0.1.0" } }));
    const { api, getToken } = client(fetch);
    await api.request("/api/mobile/config", { schema: anything, publicEndpoint: true });
    expect(headers(calls[0]).Authorization).toBeUndefined();
    expect(getToken).not.toHaveBeenCalled();
  });

  it("turns the server's error body into an ApiError with its message", async () => {
    const { fetch } = server(json(403, { error: { code: "FORBIDDEN", message: "You cannot do that." } }));
    const error = await client(fetch).api.request("/api/me", { schema: meSchema }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: "FORBIDDEN", message: "You cannot do that.", transient: false });
  });

  it("gives a plain message for server failures without an error body", async () => {
    const { fetch } = server(new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(client(fetch).api.request("/api/me", { schema: meSchema })).rejects.toMatchObject({ status: 502, code: "HTTP_ERROR", transient: true });
  });

  it("reports no connection as offline", async () => {
    const { fetch } = server(new TypeError("Network request failed"));
    await expect(client(fetch).api.request("/api/me", { schema: meSchema })).rejects.toMatchObject({ status: 0, code: "NETWORK_ERROR", transient: true });
  });

  it("refuses data that does not match the expected shape", async () => {
    const { fetch } = server(json(200, { data: { ...me, companies: [{ id: "c1", name: "Demo", role: "SUPERUSER" }] } }));
    await expect(client(fetch).api.request("/api/me", { schema: meSchema })).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("times out a request that never answers", async () => {
    const fetch = jest.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    })) as unknown as typeof globalThis.fetch;
    const api = createApiClient({ baseUrl: BASE, getToken: async () => "t", fetch, timeoutMs: 10 });
    await expect(api.request("/api/me", { schema: meSchema })).rejects.toMatchObject({ code: "TIMEOUT" });
  });
});
