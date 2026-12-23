import { getResponse, updateResponse } from "@/modules/video-calls/server/http";

type RouteContext = {params: Promise<{callId: string}>};
export async function GET(request: Request, {params}: RouteContext) { return getResponse(request, (await params).callId); }
export async function PUT(request: Request, {params}: RouteContext) { return updateResponse(request, (await params).callId); }
