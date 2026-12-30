import { dealPropertiesResponse } from "@/modules/deals/server/http";

export const GET = (request: Request) => dealPropertiesResponse(request);
