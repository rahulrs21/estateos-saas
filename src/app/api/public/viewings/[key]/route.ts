import { clientActionResponse } from "@/modules/calendar/server/http";

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) { return clientActionResponse(request, (await params).key); }
