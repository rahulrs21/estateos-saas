import { workingHoursResponse } from "@/modules/calendar/server/http";

export const POST = (request: Request) => workingHoursResponse(request);
