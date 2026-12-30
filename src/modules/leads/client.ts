"use client";

interface ApiError { error?: { code?: string; message?: string } }

/** The server's own words, with its code for the few refusals a screen handles itself. */
export class LeadRequestError extends Error {
  constructor(message: string, public readonly code?: string) { super(message); this.name = "LeadRequestError"; }
}

async function csrfToken() {
  const response = await fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store" });
  const security: ApiError & { csrfToken?: string } = await response.json();
  if (!response.ok || !security.csrfToken) throw new Error(security.error?.message || "Could not prepare a secure request. Reload and try again.");
  return security.csrfToken;
}

/** Sends one file as the request body. Header values are encoded, because a file name can hold any letters. */
export async function leadUpload<T>(path: string, file: File, details: Record<string, string>, organizationId: string): Promise<T> {
  const response = await fetch(path, {
    method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { ...Object.fromEntries(Object.entries(details).map(([name, value]) => [name, encodeURIComponent(value)])), "Content-Type": file.type, "X-CSRF-Token": await csrfToken(), "X-EstateOS-Organization": organizationId },
    body: file,
  });
  const result: ApiError & { data?: T } = await response.json().catch(() => ({}));
  if (!response.ok || result.data === undefined) throw new LeadRequestError(result.error?.message || "The file could not be uploaded. Please try again.", result.error?.code);
  return result.data;
}

/** Mutations use the existing HttpOnly session and same-origin CSRF exchange. */
export async function leadRequest<T>(path: string, method: "POST" | "PATCH", body: unknown, organizationId: string): Promise<T> {
  const token = await csrfToken();
  const response = await fetch(path, {
    method, credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": token, "X-EstateOS-Organization": organizationId },
    body: JSON.stringify(body),
  });
  const result: ApiError & { data?: T } = await response.json();
  if (!response.ok || result.data === undefined) {
    throw new LeadRequestError(result.error?.message || "The change could not be saved. Please try again.", result.error?.code);
  }
  return result.data;
}
