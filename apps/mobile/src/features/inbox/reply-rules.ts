import { formatLeadDate } from "@estateos/shared/leads";
import type { MobileConversation } from "@estateos/shared/mobile";

import type { IconName } from "@/design/icon";

/** Why the message box is closed, in plain words; null when the member can write. */
export function blockedReason(data: MobileConversation): { icon: IconName; text: string } | null {
  const { conversation, composer } = data;
  if (conversation.optedOut) return { icon: "lock", text: "This customer opted out of messages. Replies cannot be sent." };
  if (!composer.sendMode) return { icon: "lock", text: composer.note };
  if (composer.templateOnly) {
    const closed = conversation.serviceWindow?.closesAt ? ` (it closed ${formatLeadDate(conversation.serviceWindow.closesAt, true)})` : "";
    return { icon: "clock", text: `WhatsApp's 24-hour reply window is closed${closed}. Only an approved template can be sent now; send one from EstateOS on the web.` };
  }
  return null;
}

