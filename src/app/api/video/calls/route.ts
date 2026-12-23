import { createResponse, listResponse } from "@/modules/video-calls/server/http";

export async function GET(request: Request) { return listResponse(request); }
export async function POST(request: Request) { return createResponse(request); }
