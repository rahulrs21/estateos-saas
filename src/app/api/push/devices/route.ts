import { write } from "@/modules/communications/server/http";
import { registerDevice, unregisterDevice } from "@/modules/push/server/service";

/** Turns call alerts on or off for this browser (docs/VIDEO_CALLS.md#push). */
export async function POST(request: Request) { return write(request, "push.register", registerDevice, 201); }
export async function DELETE(request: Request) { return write(request, "push.unregister", unregisterDevice); }
