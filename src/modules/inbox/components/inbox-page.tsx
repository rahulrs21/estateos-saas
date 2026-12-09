import Link from "next/link";
import { Settings } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth/session";
import { requireCompanyWorkspace } from "@/modules/organizations/server/workspace";
import { InboxApp } from "./inbox-app";
import { StartWhatsAppConversation } from "./start-whatsapp";

/** The inbox page body (server): the company comes from the signed-in member's active workspace. */
export async function InboxPageBody({ conversationId }: { conversationId: string | null }) {
  const { activeCompany } = await requireCompanyWorkspace();
  const user = await requireSession();
  // For filling template blanks quickly (the member's own name and the company's).
  const me = {name: user.name ?? "", company: activeCompany.name};
  // A slim title row, so the conversation gets the height (like a chat app); the description is the title's tooltip.
  // Phones: the top bar already names the page, so only the actions show, and they step aside while a conversation is open.
  return <div className="group/inbox -mt-3 space-y-2">
    <div className="flex h-8 items-center justify-end gap-2 group-has-data-conversation-open/inbox:max-md:hidden md:h-auto md:flex-wrap md:justify-between">
      <h1 className="sr-only text-lg font-semibold tracking-tight md:not-sr-only" title="WhatsApp, email and website enquiries in one place.">Inbox</h1>
      <div className="flex items-center gap-2"><StartWhatsAppConversation organizationId={activeCompany.id} me={me} />
        <Link href="/inbox/settings" className={buttonVariants({variant: "outline", size: "sm"})} title="Inbox settings"><Settings aria-hidden="true" /><span className="sr-only sm:not-sr-only">Inbox settings</span></Link></div>
    </div>
    <InboxApp organizationId={activeCompany.id} conversationId={conversationId} me={me} />
  </div>;
}
