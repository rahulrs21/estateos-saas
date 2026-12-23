import { formatLeadDate } from "@estateos/shared/leads";
import type { MobileConversation } from "@estateos/shared/mobile";

import type { SymbolName } from "@/components/ui/glyph";

/**
 * Why the message box is closed, in plain words; null when the member can write. `template` is set
 * when an approved WhatsApp template can still be sent (outside the 24-hour window).
 */
export function blockedReason(data: MobileConversation): { icon: SymbolName; text: string; template?: boolean } | null {
  const { conversation, composer } = data;
  if (conversation.optedOut) return { icon: "lock", text: "This customer opted out of messages. Replies cannot be sent." };
  if (!composer.sendMode) return { icon: "lock", text: composer.note };
  if (composer.templateOnly) {
    const closed = conversation.serviceWindow?.closesAt ? ` (it closed ${formatLeadDate(conversation.serviceWindow.closesAt, true)})` : "";
    return composer.templates
      ? { icon: "clock", text: `WhatsApp's 24-hour reply window is closed${closed}. Only an approved template can be sent now.`, template: true }
      : { icon: "clock", text: `WhatsApp's 24-hour reply window is closed${closed}. Only an approved template can be sent now; send one from EstateOS on the web.` };
  }
  return null;
}


/** "viewing_reminder" reads as "Viewing reminder". */
export function templateTitle(name: string) {
  const words = name.replace(/_+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
