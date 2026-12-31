import "server-only";

import { connection } from "next/server";
import { parseWorkspaceJsonRequest } from "@/lib/http/request-policy";
import { getAppOrigin } from "@/modules/auth/server/config";
import { authJson } from "@/modules/auth/server/http";
import { validateCsrfRequest } from "@/modules/auth/server/request-policy";
import { errorResponse, write } from "@/modules/communications/server/http";
import { answerBooking, clientAction, draftBookingMessage, saveBookingLink } from "./booking";
import { addBusyBlock, moveViewing, removeBusyBlock, saveWorkingHours } from "./service";

/* Calendar endpoints. The company and person come from the verified session; every change needs the CSRF token and company header. */
export const moveViewingResponse = (request: Request, leadId: string, viewingId: string) => write(request, "calendar.viewing.move", (context, body) => moveViewing(context, leadId, viewingId, body));
export const addBusyBlockResponse = (request: Request) => write(request, "calendar.block.add", addBusyBlock, 201);
export const removeBusyBlockResponse = (request: Request, id: string) => write(request, "calendar.block.remove", context => removeBusyBlock(context, id));
export const workingHoursResponse = (request: Request) => write(request, "calendar.hours", saveWorkingHours);

export const saveBookingLinkResponse = (request: Request, leadId: string) => write(request, "calendar.link", (context, body) => saveBookingLink(context, leadId, body));
export const answerBookingResponse = (request: Request, leadId: string, id: string) => write(request, "calendar.request.answer", (context, body) => answerBooking(context, leadId, id, body));
export const draftBookingResponse = (request: Request, leadId: string, id: string) => write(request, "calendar.request.draft", (context, body) => draftBookingMessage(context, leadId, id, body));

/** The client's page: the signed link, same-origin and rate limits, without a session. */
export async function clientActionResponse(request: Request, key: string) {
  await connection();
  try { validateCsrfRequest(request, getAppOrigin()); return authJson({ data: await clientAction(request, key, await parseWorkspaceJsonRequest(request, 2048)) }); }
  catch (error) { return errorResponse("calendar.public", error); }
}
