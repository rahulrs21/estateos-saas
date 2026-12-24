import type { InvitationSent } from "@estateos/shared/mobile";
import { Share } from "react-native";

import { ask } from "@/lib/ask";

/**
 * What came of an invitation. Without an email provider (development and staging) the server gives
 * the private link once, and the member sends it themselves.
 */
export function showInvitationSent({ delivery }: InvitationSent, email: string, toast: (message: string) => void) {
  const { mode, previewUrl } = delivery;
  if (mode === "accepted") { toast(`Invitation emailed to ${email}`); return; }
  if (mode === "preview" && previewUrl) {
    ask("Send this link yourself", `No email was sent. The link works once, only for ${email}, and is not shown again.`, [
      { text: "Done", style: "cancel" },
      { text: "Share Link", onPress: () => { Share.share({ message: previewUrl }).catch(() => undefined); } },
    ]);
    return;
  }
  ask("The email may not have arrived", `The invitation for ${email} is saved. Wait a minute, then choose New Link to send it again.`);
}
