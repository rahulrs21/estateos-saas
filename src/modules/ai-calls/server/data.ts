import "server-only";

import { serverDataConnect } from "@/modules/communications/server/data";

/*
 * Server-only (NO_ACCESS) operations for the AI calling worker. Unlike member
 * requests, the worker reacts to the database's check tokens (a job taken by
 * another tick, a lead someone responded to), so this keeps the token and never
 * shows the raw message to anyone.
 */

const TOKEN = /\b(AI_CALL_[A-Z_]+)\b/;
const UNIQUE_VIOLATION = /unique constraint|duplicate key/i;

export class AiCallDbError extends Error {
  constructor(readonly token: string | null, readonly duplicate: boolean, readonly cause: unknown) {
    super(token ?? (duplicate ? "AI_CALL_DUPLICATE" : "AI_CALL_DATABASE_ERROR"));
    this.name = "AiCallDbError";
  }
}

export async function worker<T>(operation: (dc: ReturnType<typeof serverDataConnect>) => Promise<{data: T}>): Promise<T> {
  const dc = serverDataConnect();
  try {
    return (await operation(dc)).data;
  } catch (error) {
    const provider = typeof error === "object" && error !== null ? error as {code?: unknown; message?: unknown} : {};
    const message = typeof provider.message === "string" ? provider.message : "";
    const token = TOKEN.exec(message)?.[1] ?? null;
    throw new AiCallDbError(token, provider.code === "data-connect/already-exists" || (!token && UNIQUE_VIOLATION.test(message)), error);
  }
}
