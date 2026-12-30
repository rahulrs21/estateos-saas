import "server-only";

import type { z } from "zod";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import type { Context } from "./data";

/** Shared by the deal services: checked input, and who is acting for which company. */
export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new WorkspaceError("VALIDATION_ERROR", 400, result.error.issues[0].message);
  return result.data;
}
export const actor = (context: Context) => ({ organizationId: context.organizationId, actorUid: context.request.user.uid });
