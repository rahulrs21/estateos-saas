import { write } from "@/modules/communications/server/http";
import { testDevice } from "@/modules/push/server/service";

export async function POST(request: Request) { return write(request, "push.test", testDevice); }
