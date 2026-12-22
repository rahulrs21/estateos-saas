import { subjectResponse } from "@/modules/video-calls/server/http";

export async function GET(request: Request) { return subjectResponse(request); }
