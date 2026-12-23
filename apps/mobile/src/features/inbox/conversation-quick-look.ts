import { router } from "expo-router";

import type { QuickAction } from "@/components/ui/quick-look";

import type { InboxRowView } from "./inbox-model";

/** Quick Look on a conversation (a long press): open it, or its details (status, priority, assignee). */
export function conversationQuickActions(row: InboxRowView, open: (conversationId: string) => void): QuickAction[] {
  return [
    { label: "Open Conversation", symbol: "arrowRight", onPress: () => open(row.id) },
    { label: "Status, Priority and Assignee", symbol: "more", onPress: () => router.push({ pathname: "/conversation-manage", params: { conversationId: row.id } }) },
  ];
}
