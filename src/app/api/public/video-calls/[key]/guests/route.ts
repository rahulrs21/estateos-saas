import { knockResponse } from "@/modules/video-calls/server/http";

export async function POST(request: Request, {params}: {params: Promise<{key: string}>}) { return knockResponse(request, (await params).key); }
