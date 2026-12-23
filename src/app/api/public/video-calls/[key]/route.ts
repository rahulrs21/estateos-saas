import { publicCallResponse } from "@/modules/video-calls/server/http";

export async function GET(request: Request, {params}: {params: Promise<{key: string}>}) { return publicCallResponse(request, (await params).key); }
