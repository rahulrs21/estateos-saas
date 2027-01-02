import { addBusyBlockResponse } from "@/modules/calendar/server/http";

export const POST = (request: Request) => addBusyBlockResponse(request);
