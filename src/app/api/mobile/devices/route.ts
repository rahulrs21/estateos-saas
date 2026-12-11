import { leadMutationResponse } from "@/modules/leads/server/http";
import { registerDevice, unregisterDevice } from "@/modules/mobile/server/devices";

/** Registers this phone for the member's push notifications in the active company (docs/MOBILE_APP.md#push). */
export async function POST(request: Request) {
  return leadMutationResponse(request, registerDevice, undefined, 201);
}

/** Removes this phone from push notifications (signing out). */
export async function DELETE(request: Request) {
  return leadMutationResponse(request, unregisterDevice);
}
