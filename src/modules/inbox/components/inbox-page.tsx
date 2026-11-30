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
  return <div className="-mt-3 space-y-2 md:-mt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-lg font-semibold tracking-tight" title="WhatsApp, email and website enquiries in one place.">Inbox</h1>
      <div className="flex flex-wrap items-center gap-2"><StartWhatsAppConversation organizationId={activeCompany.id} me={me} />
        <Link href="/inbox/settings" className={buttonVariants({variant: "outline", size: "sm"})}><Settings aria-hidden="true" />Inbox settings</Link></div>
    </div>
    <InboxApp organizationId={activeCompany.id} conversationId={conversationId} me={me} />
  </div>;
}
