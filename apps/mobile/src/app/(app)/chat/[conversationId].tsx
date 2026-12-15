import { useLocalSearchParams } from "expo-router";

import { Placeholder } from "@/navigation/placeholder";

export default function ChatScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  return <Placeholder name={`Chat (${conversationId})`} header="plain" links={[{ label: "Details", href: { pathname: "/conversation-manage", params: { conversationId } } }]} />;
}
