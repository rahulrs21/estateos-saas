import { apiErrorSchema } from "@estateos/shared/mobile";
import type { z } from "zod";

/** Every failure the app shows comes through here, with a message fit for people. */
export class ApiError extends Error {
  constructor(
    /** HTTP status; 0 when the request never got an answer. */
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Worth retrying automatically: no answer, a timeout or a server-side failure. */
  get transient() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export const OFFLINE_MESSAGE = "You are offline. Check your connection and try again.";

export interface ApiClientOptions {
  baseUrl: string;
  /** The signed-in user's Firebase ID token, refreshed by Firebase when needed or when forced. */
  getToken: (forceRefresh: boolean) => Promise<string | null>;
  /** Called when the server still refuses a fresh token: the session is over on this device. */
  onSessionEnded?: () => void;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface RequestOptions<T> {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** Validates `data` from the response; the app never trusts an unexpected shape. */
  schema: z.ZodType<T>;
  /** The company the screen is showing; the server refuses the change if it is no longer active. */
  organizationId?: string;
  /** Endpoints that need no sign-in, such as the app's version policy. */
  publicEndpoint?: boolean;
  signal?: AbortSignal;
}

export type ApiClient = ReturnType<typeof createApiClient>;

export function createApiClient({ baseUrl, getToken, onSessionEnded, fetch: send = fetch, timeoutMs = 20_000 }: ApiClientOptions) {
  const origin = baseUrl.replace(/\/+$/, "");

  async function attempt(path: string, options: RequestOptions<unknown>, token: string | null) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.organizationId) headers["x-estateos-organization"] = options.organizationId;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const abort = () => controller.abort();
    options.signal?.addEventListener("abort", abort);
    try {
      return await send(origin + path, {
        method: options.method ?? "GET",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch {
      if (options.signal?.aborted) throw new ApiError(0, "CANCELLED", "The request was cancelled.");
      if (controller.signal.aborted) throw new ApiError(0, "TIMEOUT", "The server took too long to answer. Try again.");
      throw new ApiError(0, "NETWORK_ERROR", OFFLINE_MESSAGE);
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
    }
  }

  async function request<T>(path: string, options: RequestOptions<T>): Promise<T> {
    // The token only ever goes to this server's API, never to another host or a page.
    if (!/^\/api\/[A-Za-z0-9/_\-.?=&%]*$/.test(path) || path.includes("..")) {
      throw new ApiError(0, "INVALID_PATH", "This request is not allowed.");
    }
    let token: string | null = null;
    if (!options.publicEndpoint) {
      token = await getToken(false);
      if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }

    let response = await attempt(path, options, token);
    if (response.status === 401 && !options.publicEndpoint) {
      // The token may have expired in flight or been revoked: retry once with a fresh one.
      const fresh = await getToken(true).catch(() => null);
      if (fresh) response = await attempt(path, options, fresh);
      if (response.status === 401) onSessionEnded?.();
    }

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(body);
      if (parsed.success) throw new ApiError(response.status, parsed.data.error.code, parsed.data.error.message);
      throw new ApiError(response.status, "HTTP_ERROR", response.status >= 500
        ? "EstateOS is having trouble right now. Try again in a moment."
        : "The request could not be completed.");
    }

    const envelope = typeof body === "object" && body !== null && "data" in body ? (body as { data: unknown }).data : undefined;
    const parsed = options.schema.safeParse(envelope);
    if (!parsed.success) {
      throw new ApiError(response.status, "INVALID_RESPONSE", "The app received data it does not understand. Update the app or try again later.");
    }
    return parsed.data;
  }

  return { request };
}
