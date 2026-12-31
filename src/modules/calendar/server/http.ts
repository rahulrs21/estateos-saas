import "server-only";

import { write } from "@/modules/communications/server/http";
import { addBusyBlock, moveViewing, removeBusyBlock, saveWorkingHours } from "./service";

/* Calendar endpoints. The company and person come from the verified session; every change needs the CSRF token and company header. */
export const moveViewingResponse = (request: Request, leadId: string, viewingId: string) => write(request, "calendar.viewing.move", (context, body) => moveViewing(context, leadId, viewingId, body));
export const addBusyBlockResponse = (request: Request) => write(request, "calendar.block.add", addBusyBlock, 201);
export const removeBusyBlockResponse = (request: Request, id: string) => write(request, "calendar.block.remove", context => removeBusyBlock(context, id));
export const workingHoursResponse = (request: Request) => write(request, "calendar.hours", saveWorkingHours);
